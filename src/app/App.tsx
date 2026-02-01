import Map from "../game/components/Map";
import Pebble from "../game/components/Pebble";

export default function App() {
  return (
    <Map>
      {({ stageRef, groundRef, lakeRef, overlayRef }) => (
        <Pebble stageRef={stageRef} groundRef={groundRef} lakeRef={lakeRef} overlayRef={overlayRef} />
      )}
    </Map>
  );
}
