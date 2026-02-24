import { Link } from "react-router-dom";

export default function Nav() {
  return (
    <nav style={{ borderBottom: "1px solid #ccc", padding: "0.5rem 1rem", marginBottom: "1rem" }}>
      <Link to="/" style={{ marginRight: "1rem" }}>Raise Request</Link>
      <Link to="/inbox" style={{ marginRight: "1rem" }}>Inbox</Link>
      <Link to="/admin/service" style={{ marginRight: "1rem" }}>Service Builder</Link>
      <Link to="/admin/workflow">Workflow Builder</Link>
    </nav>
  );
}
