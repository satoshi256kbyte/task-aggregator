import { render } from "preact";
import { App } from "./App";

const root = document.getElementById("app");
if (root !== null)
  render(<App path={window.location.pathname} search={window.location.search} />, root);
