import { useState } from "react";
import FlashPage from "./FlashPage";
import GravityDashboard from "./GravityDashboard";

function App() {
  const [page, setPage] = useState("flash");

  if (page === "flash") {
    return <FlashPage onEnter={() => setPage("dashboard")} />;
  }

  if (page === "dashboard") {
    return <GravityDashboard />;
  }
}

export default App;