import "@xyflow/react/dist/style.css";
import "./style.css";
import "./editorial.css";
import "./workspace.css";
export const metadata = { title: "DesignCritic · Architecture lab" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
