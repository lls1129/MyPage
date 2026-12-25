// What the globes are painted with. Light comes from `sun`; `real` is 1 for
// day and night as they are, 0 for daylight everywhere.

const RIM = /* glsl */ `
  // The air at the edge of the globe: pink where the Sun rises or sets,
  // lavender by day, a dim indigo by night.
  vec3 airColour(float s) {
    vec3 night = vec3(0.070, 0.062, 0.270);
    vec3 day = vec3(0.420, 0.470, 0.980);
    vec3 dusk = vec3(0.900, 0.300, 0.440);
    vec3 colour = mix(night, day, smoothstep(-0.05, 0.45, s));
    return mix(colour, dusk, 0.75 * exp(-pow((s - 0.04) / 0.17, 2.0)));
  }
`;

export const BALL = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vUp;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vUp = normalize(mat3(modelMatrix) * position);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const EARTH = /* glsl */ `
  uniform sampler2D before, now, tile, night, clouds;
  uniform float fade, tileAmount, nightAmount, cloudAmount, cloudShift, real, near;
  uniform vec4 part; // which part of the whole map this piece is
  uniform vec3 sun;
  varying vec2 vUv;
  varying vec3 vUp;
  varying vec3 vWorld;
  ${RIM}
  void main() {
    vec2 uv = part.xy + vUv * part.zw;
    vec3 up = normalize(vUp);
    vec3 eye = normalize(cameraPosition - vWorld);
    vec3 ground = mix(texture2D(before, uv).rgb, texture2D(now, uv).rgb, fade);
    if (tileAmount > 0.0) ground = mix(ground, texture2D(tile, vUv).rgb, tileAmount);
    float water = smoothstep(0.05, 0.20, ground.b - ground.r);

    float s = dot(up, sun);
    float day = mix(1.0, smoothstep(-0.12, 0.24, s), real);
    float light = mix(0.78 + 0.42 * max(s, 0.0), 0.22 + 1.10 * pow(max(s, 0.0), 0.6), real);

    // Clouds throw a soft shadow, away from the Sun.
    vec3 east = normalize(vec3(up.z, 0.0001, -up.x));
    vec2 away = vec2(dot(sun, east), dot(sun, cross(up, east))) * 0.0035;
    float shadow = texture2D(clouds, uv + vec2(cloudShift, 0.0) + away).r * cloudAmount;
    vec3 lit = ground * light * (1.0 - 0.45 * shadow);
    // Low light is warm.
    lit *= mix(vec3(1.0), vec3(1.35, 0.82, 0.86), real * exp(-pow((s - 0.06) / 0.16, 2.0)));
    // The Sun on the water.
    float half_ = max(dot(up, normalize(sun + eye)), 0.0);
    float glint = pow(half_, 220.0) * 0.55 + pow(half_, 36.0) * 0.12;
    lit += water * glint * vec3(0.95, 0.76, 0.82) * day * mix(0.35, 1.0, real);

    // By night: moonlight, and the lights of the cities with a glow around them.
    float town = texture2D(night, uv).r;
    float glow = texture2D(night, uv, 3.0).r;
    // Up close it is lighter, to see where one is.
    vec3 dark = ground * mix(vec3(0.105, 0.110, 0.235), vec3(0.300, 0.290, 0.420), near) + vec3(0.006, 0.006, 0.026);
    dark += (town * vec3(1.00, 0.60, 0.24) * mix(1.5, 0.75, near) + glow * vec3(0.95, 0.36, 0.24) * mix(0.55, 0.15, near)) * nightAmount * (1.0 - 0.5 * shadow);

    vec3 colour = mix(dark, lit, day);
    float edge = pow(1.0 - max(dot(up, eye), 0.0), 2.6);
    colour = mix(colour, airColour(mix(0.6, s, real)), edge * mix(0.62, 0.80, day) * (1.0 - 0.55 * near));
    gl_FragColor = vec4(colour, 1.0);
    #include <colorspace_fragment>
  }
`;

export const CLOUDS = /* glsl */ `
  uniform sampler2D clouds;
  uniform float cloudAmount, cloudShift, real;
  uniform vec3 sun;
  varying vec2 vUv;
  varying vec3 vUp;
  varying vec3 vWorld;
  void main() {
    vec3 up = normalize(vUp);
    vec3 eye = normalize(cameraPosition - vWorld);
    float s = dot(up, sun);
    float day = mix(1.0, smoothstep(-0.16, 0.26, s), real);
    float thick = texture2D(clouds, vUv + vec2(cloudShift, 0.0)).r;
    vec3 white = mix(vec3(0.10, 0.10, 0.24), vec3(0.97, 0.96, 1.0), day);
    white *= mix(vec3(1.0), vec3(1.08, 0.70, 0.76), real * day * exp(-pow((s - 0.05) / 0.17, 2.0)));
    float edge = max(dot(up, eye), 0.0);
    float alpha = smoothstep(0.02, 0.85, thick) * mix(0.35, 0.90, day) * smoothstep(0.0, 0.25, edge) * cloudAmount;
    gl_FragColor = vec4(white, alpha);
    #include <colorspace_fragment>
  }
`;

export const MOON = /* glsl */ `
  uniform sampler2D before, now, relief;
  uniform float fade, reliefAmount, real;
  uniform vec3 sun;
  varying vec2 vUv;
  varying vec3 vUp;
  varying vec3 vWorld;
  void main() {
    vec3 up = normalize(vUp);
    vec3 eye = normalize(cameraPosition - vWorld);
    vec3 ground = mix(texture2D(before, vUv).rgb, texture2D(now, vUv).rgb, fade);
    // How steep the ground is: the upper half of the picture says so for
    // east, the lower half for north.
    vec2 steep = vec2(texture2D(relief, vec2(vUv.x, 0.5 + vUv.y * 0.5)).r, texture2D(relief, vec2(vUv.x, vUv.y * 0.5)).r) * 2.0 - 1.0;
    vec3 east = normalize(vec3(up.z, 0.0001, -up.x));
    vec3 slope = normalize(up - (steep.x * east + steep.y * cross(up, east)) * reliefAmount);
    float s = dot(slope, sun);
    float ball = smoothstep(-0.10, 0.10, dot(up, sun)); // no lit slopes far into the night
    float light = pow(max(s, 0.0), 0.75) * ball;
    vec3 shine = mix(vec3(0.120, 0.110, 0.220), vec3(1.90, 1.76, 1.68), light); // earthshine to sunlight
    vec3 colour = ground * ground * 0.85 + ground * 0.48; // a little more contrast between seas and highlands
    colour *= shine;
    float edge = pow(1.0 - max(dot(up, eye), 0.0), 3.0);
    colour += edge * vec3(0.30, 0.26, 0.50) * mix(0.18, 0.42, light);
    gl_FragColor = vec4(colour, 1.0);
    #include <colorspace_fragment>
  }
`;

/** A shine around the globe. It gets weaker with the distance at which the
 *  line of sight passes the globe. */
export const GLOW = /* glsl */ `
  uniform vec3 sun, centre;
  uniform float size, real, strength;
  uniform float moon;
  varying vec3 vWorld;
  ${RIM}
  void main() {
    vec3 from = (cameraPosition - centre) / size;
    vec3 ray = normalize(vWorld - cameraPosition);
    vec3 nearest = from - ray * dot(from, ray);
    float past = length(nearest) - 1.0;
    if (past < -0.02) discard;
    float s = mix(0.6, dot(normalize(nearest), sun), real);
    float air = exp(-max(past, 0.0) * 30.0) * 0.72 + exp(-max(past, 0.0) * 8.0) * 0.13;
    vec3 colour = mix(airColour(s) * mix(0.32, 1.15, smoothstep(-0.35, 0.30, s)), vec3(0.42, 0.36, 0.62) * mix(0.25, 0.62, smoothstep(-0.4, 0.5, s)), moon);
    // Further out it turns to the pink of the site.
    colour = mix(colour, vec3(0.80, 0.36, 0.62) * (0.35 + 0.65 * length(colour)), smoothstep(0.02, 0.20, past) * 0.55);
    gl_FragColor = vec4(colour * air * strength * smoothstep(0.34, 0.12, past), 1.0);
    #include <colorspace_fragment>
  }
`;

export const SKY_BALL = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = position;
    // Always around the camera, so that it never comes closer.
    gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  }
`;

export const SKY = /* glsl */ `
  uniform sampler2D milky;
  uniform mat3 toStars;
  uniform vec3 sun;
  uniform float real, milkyAmount;
  varying vec3 vDirection;
  void main() {
    vec3 d = normalize(vDirection);
    vec3 s = toStars * d;
    vec2 uv = vec2(fract(0.5 - atan(-s.z, s.x) / 6.2831853), asin(clamp(s.y, -1.0, 1.0)) / 3.1415927 + 0.5);
    float band = texture2D(milky, uv).r * milkyAmount;
    vec3 colour = mix(vec3(0.0060, 0.0045, 0.0200), vec3(0.0140, 0.0100, 0.0420), 0.5 + 0.5 * d.y);
    colour += band * band * vec3(0.120, 0.060, 0.170) + band * band * band * band * vec3(0.090, 0.075, 0.075);
    // The Sun, with a wide soft glow.
    float a = max(dot(d, sun), 0.0);
    colour += real * (smoothstep(0.99945, 0.99975, a) * vec3(1.6, 1.35, 1.2) + pow(a, 1400.0) * vec3(0.9, 0.62, 0.55) + pow(a, 90.0) * vec3(0.20, 0.09, 0.13) + pow(a, 12.0) * vec3(0.030, 0.012, 0.030));
    gl_FragColor = vec4(colour, 1.0);
    #include <colorspace_fragment>
  }
`;

export const STAR_POINT = /* glsl */ `
  attribute float magnitude;
  attribute vec3 tint;
  uniform float dots, time, twinkle;
  varying vec3 vTint;
  varying float vShine;
  void main() {
    vec3 world = mat3(modelMatrix) * position;
    gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * world, 1.0);
    gl_Position.z = gl_Position.w * 0.99999; // behind everything else
    float bright = pow(10.0, -0.16 * (magnitude + 1.5)); // 1 for Sirius
    gl_PointSize = (1.5 + 4.2 * bright) * dots;
    vTint = tint;
    float flicker = 1.0 - twinkle * 0.35 * (0.5 + 0.5 * sin(time * (0.8 + fract(magnitude * 17.3) * 1.6) + position.x * 97.0));
    vShine = clamp(0.16 + 1.15 * sqrt(bright), 0.0, 1.0) * flicker;
  }
`;

export const STAR = /* glsl */ `
  varying vec3 vTint;
  varying float vShine;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float shape = smoothstep(1.0, 0.25, r);
    gl_FragColor = vec4(vTint * vShine * shape, 1.0);
    #include <colorspace_fragment>
  }
`;

/** The Moon in the Earth's sky, the Earth in the Moon's. */
export const FAR_BALL = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 sun;
  uniform float real;
  varying vec2 vUv;
  varying vec3 vUp;
  void main() {
    float light = mix(1.0, smoothstep(-0.05, 0.25, dot(normalize(vUp), sun)), real);
    gl_FragColor = vec4(texture2D(map, vUv).rgb * (0.03 + 1.15 * light), 1.0);
    #include <colorspace_fragment>
  }
`;
