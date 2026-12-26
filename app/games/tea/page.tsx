import { GamePage, metadataFor } from "../GamePage";
import { Tea } from "./Tea";

export const metadata = metadataFor("tea");

export default function Page() {
  return (
    <GamePage slug="tea">
      <Tea />
    </GamePage>
  );
}
