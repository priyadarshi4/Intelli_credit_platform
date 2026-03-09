import { Routes, Route, Navigate } from "react-router-dom";
import Layout from "./components/Layout";
import Dashboard from "./pages/Dashboard";
import Analysis from "./pages/Analysis";
import Timeline from "./pages/Timeline";
import GraphView from "./pages/GraphView";
import CAMReport from "./pages/CAMReport";
import Copilot from "./pages/Copilot";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="analysis" element={<Analysis />} />
        <Route path="timeline" element={<Timeline />} />
        <Route path="graph" element={<GraphView />} />
        <Route path="cam" element={<CAMReport />} />
        <Route path="copilot" element={<Copilot />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Route>
    </Routes>
  );
}
