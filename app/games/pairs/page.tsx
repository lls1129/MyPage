import { gamePhotos } from "@/lib/games/photos";
import { GamePage, metadataFor } from "../GamePage";
import { Pairs } from "./Pairs";

export const metadata = metadataFor("pairs");

export default async function Page() {
  return (
    <GamePage slug="pairs">
      <Pairs photos={await gamePhotos()} />
    </GamePage>
  );
}
