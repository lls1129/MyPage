import { GamePage, metadataFor } from "../GamePage";
import { Moons } from "./Moons";

export const metadata = metadataFor("moons");

export default function Page() {
  return (
    <GamePage slug="moons">
      <Moons />
    </GamePage>
  );
}
