import { Routes, Route } from "react-router-dom";
import WorkflowBuilderPage from "./pages/WorkflowBuilderPage.jsx";
import ServiceFormBuilder from "./pages/ServiceFormBuilder.jsx";
import RaiseRequest from "./pages/RaiseRequest.jsx";
import Inbox from "./pages/Inbox.jsx";
import TaskAction from "./pages/TaskAction.jsx";
import AllRequests from "./pages/AllRequests.jsx";
import RequestDetail from "./pages/RequestDetail.jsx";

export const router = (
  <Routes>
    <Route path="/" element={<RaiseRequest />} />
    <Route path="/admin/service" element={<ServiceFormBuilder />} />
    <Route path="/admin/workflow" element={<WorkflowBuilderPage />} />
    <Route path="/inbox" element={<Inbox />} />
    <Route path="/requests" element={<AllRequests />} />
    <Route path="/requests/:id" element={<RequestDetail />} />
    <Route path="/tasks/:requestId/:stepId" element={<TaskAction />} />
  </Routes>
);
