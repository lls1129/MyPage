// Stand-in for Supabase, so tests never touch the real project.
//
// Speaks just enough of three Supabase services for this site:
//   /rest/v1     tables (PostgREST), run as real SQL with the caller's role,
//                so row-level security is tested for real
//   /auth/v1     two made-up people (the admin, and somebody else)
//   /storage/v1  files, kept in memory
//
// Anything the site asks for that isn't supported here answers with an
// error instead of guessing, so a test can't pass by accident.

import http from "node:http";
import { randomUUID } from "node:crypto";

export const ANON_KEY = "test-anon-key";
export const SERVICE_KEY = "test-service-key";
export const ADMIN_EMAIL = "admin@test.local";
/** The sign-in code the stand-in "emails". */
export const LOGIN_CODE = "123456";

const ident = (s) => {
  if (!/^[a-z_][a-z0-9_]*$/i.test(s)) throw new Fail(400, "PGRST100", `unsupported identifier: ${s}`);
  return `"${s}"`;
};
const literal = (v) => `'${String(v).replaceAll("'", "''")}'`;

class Fail extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}

const RESERVED = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);
const COMPARE = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", like: "like", ilike: "ilike", cs: "@>", ov: "&&" };

function splitList(raw) {
  // in.(a,"b,c",d)
  const out = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c === "\\" && quoted) cur += raw[++i];
    else if (c === '"') quoted = !quoted;
    else if (c === "," && !quoted) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  if (raw.length) out.push(cur);
  return out;
}

function condition(column, expr) {
  if (expr.startsWith("not.")) return `not (${condition(column, expr.slice(4))})`;
  const dot = expr.indexOf(".");
  const op = expr.slice(0, dot);
  const value = expr.slice(dot + 1);
  const col = `t.${ident(column)}`;
  if (op === "is") {
    if (!["null", "true", "false"].includes(value)) throw new Fail(400, "PGRST100", `bad is.${value}`);
    return `${col} is ${value}`;
  }
  if (op === "in") {
    const items = splitList(value.slice(1, -1));
    return items.length ? `${col} in (${items.map(literal).join(",")})` : "false";
  }
  if (!COMPARE[op]) throw new Fail(400, "PGRST100", `the stand-in backend doesn't know the filter "${op}"`);
  return `${col} ${COMPARE[op]} ${literal(op.includes("like") ? value.replaceAll("*", "%") : value)}`;
}

function where(params) {
  const parts = [];
  for (const [k, v] of params) {
    if (RESERVED.has(k)) continue;
    if (k === "or" || k === "and") throw new Fail(400, "PGRST100", `the stand-in backend doesn't know "${k}=" filters`);
    parts.push(condition(k, v));
  }
  return parts.length ? `where ${parts.join(" and ")}` : "";
}

function columns(select, alias = "t") {
  if (!select || select === "*") return `${alias}.*`;
  return select
    .split(",")
    .map((c) => (c.trim() === "*" ? `${alias}.*` : `${alias}.${ident(c.trim())}`))
    .join(", ");
}

function orderBy(order) {
  if (!order) return "";
  const parts = order.split(",").map((part) => {
    const [col, ...mods] = part.split(".");
    const dir = mods.includes("desc") ? "desc" : "asc";
    const nulls = mods.includes("nullslast") ? " nulls last" : mods.includes("nullsfirst") ? " nulls first" : "";
    return `t.${ident(col)} ${dir}${nulls}`;
  });
  return `order by ${parts.join(", ")}`;
}

export function createBackend(db) {
  const files = new Map(); // "bucket/key" → { body, type }
  const uploadTokens = new Map();
  const writes = []; // every change the site made, for tests to look at
  const problems = []; // requests the stand-in couldn't answer
  let schema = null;
  let count = null; // see rounds()

  const people = Object.fromEntries(
    [
      ["admin", ADMIN_EMAIL],
      ["visitor", "someone@else.local"],
      ["counted", "counted@else.local"], // for rounds() below
    ].map(([who, email]) => {
      const user = {
        id: randomUUID(),
        aud: "authenticated",
        role: "authenticated",
        email,
        app_metadata: {},
        user_metadata: {},
        created_at: "2026-01-01T00:00:00Z",
      };
      const token = [{ alg: "HS256", typ: "JWT" }, { sub: user.id, email, exp: 4102444800 }]
        .map((o) => Buffer.from(JSON.stringify(o)).toString("base64url"))
        .concat("signature")
        .join(".");
      return [who, { user, token }];
    })
  );
  const session = (p) => ({
    access_token: p.token,
    token_type: "bearer",
    expires_in: 36000,
    expires_at: Math.floor(Date.now() / 1000) + 36000,
    refresh_token: `refresh-${p.user.email}`,
    user: p.user,
  });

  async function columnsOf(table) {
    if (!schema) {
      const { rows } = await db.query(
        `select table_name, column_name from information_schema.columns where table_schema = 'public' order by ordinal_position`
      );
      schema = new Map();
      for (const r of rows) schema.set(r.table_name, [...(schema.get(r.table_name) ?? []), r.column_name]);
    }
    return schema.get(table) ?? null;
  }

  async function rest(req, url, body) {
    const table = url.pathname.slice("/rest/v1/".length);
    const known = await columnsOf(table);
    if (!known) {
      throw new Fail(404, "PGRST205", `Could not find the table 'public.${table}' in the schema cache`);
    }
    const key = req.headers.apikey;
    const bearer = (req.headers.authorization ?? "").replace(/^Bearer /, "");
    if (key !== ANON_KEY && key !== SERVICE_KEY) throw new Fail(401, "PGRST301", "Invalid API key");
    const role =
      key === SERVICE_KEY ? "service_role" : Object.values(people).some((p) => p.token === bearer) ? "authenticated" : "anon";
    const q = url.searchParams;
    const prefer = req.headers.prefer ?? "";
    const select = q.get("select");

    const run = (sql) =>
      db.transaction(async (tx) => {
        await tx.exec(`set local role ${role}`);
        const { rows } = await tx.query(sql);
        return rows;
      });
    const asJson = (inner) => `select coalesce(json_agg(r), '[]')::text as j from (${inner}) r`;

    if (req.method === "GET" || req.method === "HEAD") {
      const limit = q.get("limit") ? `limit ${Number(q.get("limit"))}` : "";
      const offset = q.get("offset") ? `offset ${Number(q.get("offset"))}` : "";
      const from = `from public.${ident(table)} t ${where(q)}`;
      const total = prefer.includes("count=exact") ? (await run(`select count(*)::int as n ${from}`))[0].n : null;
      const rows = JSON.parse((await run(asJson(`select ${columns(select)} ${from} ${orderBy(q.get("order"))} ${limit} ${offset}`)))[0].j);
      return { status: 200, rows, total };
    }

    if (body !== null) {
      const unknown = Object.keys(Array.isArray(body) ? Object.assign({}, ...body) : body).find((c) => !known.includes(c));
      if (unknown) {
        throw new Fail(400, "PGRST204", `Could not find the '${unknown}' column of '${table}' in the schema cache`);
      }
    }
    writes.push({ op: req.method, table, role, query: url.search, body });

    const wanted = prefer.includes("return=representation");
    // Changes run in a CTE so the changed rows come back as JSON, the same
    // way the real service does it.
    const change = async (sql) => {
      const out = await run(`with t as (${sql}) ${asJson(`select ${columns(select)} from t`)}`);
      return JSON.parse(out[0].j);
    };
    let rows = [];
    if (req.method === "POST") {
      const list = Array.isArray(body) ? body : [body];
      const cols = [...new Set(list.flatMap((r) => Object.keys(r)))];
      const names = cols.map(ident).join(", ");
      let conflict = "";
      if (prefer.includes("missing=default") && list.some((r) => Object.keys(r).length !== cols.length)) {
        throw new Fail(400, "PGRST100", "the stand-in backend doesn't know defaults for rows with different columns");
      }
      if (prefer.includes("resolution=ignore-duplicates")) conflict = `on conflict (${q.get("on_conflict").split(",").map(ident).join(", ")}) do nothing`;
      if (prefer.includes("resolution=merge-duplicates")) {
        const { rows: pk } = await db.query(
          `select a.attname from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
           where i.indrelid = 'public.${table}'::regclass and i.indisprimary`
        );
        const on = (q.get("on_conflict") ?? pk.map((r) => r.attname).join(",")).split(",");
        const set = cols.filter((c) => !on.includes(c)).map((c) => `${ident(c)} = excluded.${ident(c)}`);
        conflict = `on conflict (${on.map(ident).join(", ")}) ${set.length ? `do update set ${set.join(", ")}` : "do nothing"}`;
      }
      rows = await change(
        `insert into public.${ident(table)} (${names})
         select ${names} from json_populate_recordset(null::public.${ident(table)}, ${literal(JSON.stringify(list))}::json) ${conflict}
         returning *`
      );
    } else if (req.method === "PATCH") {
      if (!where(q)) throw new Fail(400, "21000", "UPDATE requires a WHERE clause");
      const set = Object.keys(body).map((c) => `${ident(c)} = patch.${ident(c)}`).join(", ");
      rows = await change(
        `update public.${ident(table)} t set ${set}
         from json_populate_record(null::public.${ident(table)}, ${literal(JSON.stringify(body))}::json) patch
         ${where(q)} returning t.*`
      );
    } else if (req.method === "DELETE") {
      if (!where(q)) throw new Fail(400, "21000", "DELETE requires a WHERE clause");
      rows = await change(`delete from public.${ident(table)} t ${where(q)} returning t.*`);
    } else {
      throw new Fail(405, "PGRST117", `unsupported method ${req.method}`);
    }
    return { status: req.method === "POST" ? 201 : wanted ? 200 : 204, rows: wanted ? rows : null, total: null };
  }

  function auth(req, url, body) {
    const p = url.pathname.slice("/auth/v1/".length);
    if (p === "user") {
      const who = Object.values(people).find((x) => req.headers.authorization === `Bearer ${x.token}`);
      if (!who) throw new Fail(401, "no_authorization", "This endpoint requires a valid Bearer token");
      return who.user;
    }
    if (p === "otp") {
      writes.push({ op: "email a sign-in code", to: body.email });
      return {};
    }
    if (p === "verify") {
      const who = Object.values(people).find((x) => x.user.email === body.email);
      if (!who || body.token !== LOGIN_CODE) throw new Fail(403, "otp_expired", "Token has expired or is invalid");
      return session(who);
    }
    if (p === "token") {
      const who = Object.values(people).find((x) => `refresh-${x.user.email}` === body.refresh_token);
      if (!who) throw new Fail(400, "refresh_token_not_found", "Invalid Refresh Token");
      return session(who);
    }
    if (p === "logout") return {};
    throw new Fail(404, "not_found", `unsupported auth call: ${p}`);
  }

  async function storage(req, url, raw) {
    const p = decodeURIComponent(url.pathname.slice("/storage/v1/".length));
    const json = () => (raw.length ? JSON.parse(raw) : {});
    const service = req.headers.authorization === `Bearer ${SERVICE_KEY}`;
    if (p.startsWith("object/public/")) {
      const f = files.get(p.slice("object/public/".length));
      if (!f) throw new Fail(400, "NoSuchKey", "Object not found"); // (400 is what the real one says)
      const headers = { "content-type": f.type, "cache-control": "max-age=3600" };
      if (url.searchParams.has("download")) {
        headers["content-disposition"] = `attachment; filename="${url.searchParams.get("download")}"`;
      }
      // Players ask for a video in parts.
      const part = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
      if (part && Number(part[1]) < f.body.length) {
        const end = Math.min(part[2] ? Number(part[2]) : Infinity, f.body.length - 1);
        return { status: 206, bytes: f.body.subarray(Number(part[1]), end + 1), headers: { ...headers, "accept-ranges": "bytes", "content-range": `bytes ${part[1]}-${end}/${f.body.length}` } };
      }
      return { bytes: f.body, headers: { ...headers, "accept-ranges": "bytes" } };
    }
    if (p.startsWith("object/upload/sign/")) {
      const ref = p.slice("object/upload/sign/".length);
      if (req.method === "POST") {
        if (!service) throw new Fail(403, "Unauthorized", "only the server may sign uploads");
        const { rows } = await db.query("select 1 from storage.buckets where id = $1", [ref.split("/")[0]]);
        if (!rows.length) throw new Fail(404, "Bucket not found", "Bucket not found");
        if (files.has(ref)) throw new Fail(409, "Duplicate", "The resource already exists");
        const token = randomUUID();
        uploadTokens.set(token, ref);
        return { json: { url: `/object/upload/sign/${ref}?token=${token}`, token } };
      }
      if (uploadTokens.get(url.searchParams.get("token")) !== ref) throw new Fail(400, "InvalidSignature", "bad upload token");
      if (files.has(ref)) throw new Fail(409, "Duplicate", "The resource already exists");
      let body = raw;
      let type = req.headers["content-type"] ?? "application/octet-stream";
      if (type.startsWith("multipart/")) {
        const form = await new Response(raw, { headers: { "content-type": type } }).formData();
        const file = [...form.values()].find((x) => typeof x !== "string");
        body = Buffer.from(await file.arrayBuffer());
        type = file.type;
      }
      // The free plan takes no bigger ones, and a bucket can be choosy.
      if (body.length > 50 * 1024 * 1024) throw new Fail(413, "Payload too large", "The object exceeded the maximum allowed size");
      const { rows: [bucket] } = await db.query("select allowed_mime_types as types from storage.buckets where id = $1", [ref.split("/")[0]]);
      if (bucket.types && !bucket.types.includes(type)) throw new Fail(415, "invalid_mime_type", `mime type ${type} is not supported`);
      files.set(ref, { body, type });
      writes.push({ op: "file saved", ref, bytes: body.length, type, start: body.subarray(0, 3).toString("hex") });
      return { json: { Key: ref } };
    }
    if (!service) throw new Fail(403, "Unauthorized", "only the server may change files");
    if (p === "object/copy") {
      const b = json();
      const src = files.get(`${b.bucketId}/${b.sourceKey}`);
      if (!src) throw new Fail(404, "not_found", "Object not found");
      files.set(`${b.destinationBucket ?? b.bucketId}/${b.destinationKey}`, src);
      return { json: { Key: `${b.bucketId}/${b.destinationKey}` } };
    }
    if (req.method === "DELETE" && /^object\/[^/]+$/.test(p)) {
      const bucket = p.slice("object/".length);
      const gone = json().prefixes.filter((k) => files.delete(`${bucket}/${k}`));
      for (const k of json().prefixes) writes.push({ op: "file deleted", ref: `${bucket}/${k}`, existed: gone.includes(k) });
      return { json: gone.map((name) => ({ name })) };
    }
    throw new Fail(404, "not_found", `unsupported storage call: ${req.method} ${p}`);
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://stand-in");
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);
    if (count && url.pathname.startsWith("/rest/") && req.headers.authorization === `Bearer ${people.counted.token}`) {
      // Answer nobody until no more questions come in: that was one round.
      // (Who somebody is gets answered at once: visitors aren't asked that.)
      clearTimeout(count.timer);
      count.round.push(url.pathname.split("/").slice(3).join("/"));
      await new Promise((answer) => {
        count.waiting.push(answer);
        count.timer = setTimeout(() => {
          count.rounds.push(count.round);
          for (const a of count.waiting) a();
          Object.assign(count, { round: [], waiting: [] });
        }, 120);
      });
    }
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS",
      "access-control-expose-headers": "content-range",
    };
    const send = (status, body, extra = {}) => {
      res.writeHead(status, { "content-type": "application/json", ...headers, ...extra });
      res.end(body === undefined || req.method === "HEAD" ? "" : Buffer.isBuffer(body) ? body : JSON.stringify(body));
    };
    try {
      if (req.method === "OPTIONS") return send(200, {});
      if (url.pathname.startsWith("/rest/v1/")) {
        const { status, rows, total } = await rest(req, url, raw.length ? JSON.parse(raw) : null);
        if (rows === null) return send(status);
        const range = { "content-range": `${rows.length ? `0-${rows.length - 1}` : "*"}/${total ?? "*"}` };
        if ((req.headers.accept ?? "").includes("vnd.pgrst.object")) {
          if (rows.length !== 1) {
            throw new Fail(406, "PGRST116", "Cannot coerce the result to a single JSON object", `The result contains ${rows.length} rows`);
          }
          return send(status, rows[0], range);
        }
        return send(status, rows, range);
      }
      if (url.pathname.startsWith("/auth/v1/")) return send(200, auth(req, url, raw.length ? JSON.parse(raw) : null));
      if (url.pathname.startsWith("/storage/v1/")) {
        const out = await storage(req, url, raw);
        return out.bytes ? send(out.status ?? 200, out.bytes, out.headers) : send(200, out.json);
      }
      throw new Fail(404, "not_found", `nothing at ${url.pathname}`);
    } catch (e) {
      const pg = !(e instanceof Fail);
      const code = e.code ?? "XX000";
      const status = !pg ? e.status : code === "23505" ? 409 : code === "42501" ? 403 : 400;
      if (/stand-in|unsupported|nothing at/.test(e.message) || (pg && !/^(22|23|42)/.test(code))) {
        problems.push(`${req.method} ${url.pathname}${url.search.slice(0, 160)} → ${code} ${e.message}`);
      }
      // Queries name the table "t"; the real service answers with its name.
      const message = e.message.replace(/\bcolumn t\./, `column ${url.pathname.split("/").pop()}.`);
      send(status, { code, message, details: e.details ?? null, hint: null, error_code: code, msg: message });
    }
  });

  return {
    server,
    db,
    files,
    writes,
    problems,
    /** What `visit` asked the database, round by round: a new round starts
     *  whenever something is asked only after an earlier answer came in.
     *  Has to make its requests as the person "counted". */
    async rounds(visit) {
      count = { rounds: [], round: [], waiting: [], timer: null };
      await visit();
      return count.rounds;
    },
    /** Tables changed shape (a migration ran) — forget the cached columns. */
    reloadSchema: () => (schema = null),
    /** What a signed-in browser sends to the database directly. */
    token: (who) => people[who].token,
    /** Cookie value for a signed-in browser. */
    sessionCookie: (who) => "base64-" + Buffer.from(JSON.stringify(session(people[who]))).toString("base64url"),
    listen: (port) => new Promise((ok, no) => server.once("error", no).listen(port, "127.0.0.1", ok)),
    close: () => new Promise((ok) => (server.closeAllConnections(), server.close(ok))),
  };
}
