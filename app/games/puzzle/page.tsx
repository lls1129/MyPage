import { gamePhotos } from "@/lib/games/photos";
import { GamePage, metadataFor } from "../GamePage";
import { Puzzle } from "./Puzzle";

export const metadata = metadataFor("puzzle");

export default async function Page() {
  return (
    <GamePage slug="puzzle">
      <Puzzle photos={await gamePhotos(true)} />
    </GamePage>
  );
}
