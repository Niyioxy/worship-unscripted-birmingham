import Dashboard from "./Dashboard";
export default function Performance() {
  return <Dashboard preview={process.env.VERCEL_ENV === "preview"} />;
}
