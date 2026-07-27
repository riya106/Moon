import React, { useState } from "react";
import ObjectiveOnePage from "./ObjectiveOnePage";
import ObjectiveOneResults from "./ObjectiveOneResults";

export default function ObjectiveOneContainer({ onBack, onNavigate }) {
  const [result, setResult] = useState(null); // holds {image_url, csv_url, stats, warnings}

  if (result) {
    return (
      <ObjectiveOneResults
        result={result}
        onBack={() => setResult(null)} // go back to upload screen to run another scene
        onNavigate={onNavigate}
      />
    );
  }

  return <ObjectiveOnePage onBack={onBack} onAnalyze={setResult} onNavigate={onNavigate} />;
}
