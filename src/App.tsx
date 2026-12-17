import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Setup } from "./pages/Setup";
import { PuzzleRoute } from "./pages/PuzzleRoute";
import { Rules } from "./pages/Rules";

function App() {
  const basename = import.meta.env.BASE_URL.replace(/\/$/, "");
  return (
    <BrowserRouter basename={basename}>
      <Routes>
        <Route path="/" element={<PuzzleRoute />} />
        <Route path="/setup" element={<Setup />} />
        <Route path="/rules" element={<Rules />} />
        <Route path="/game" element={<PuzzleRoute />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
