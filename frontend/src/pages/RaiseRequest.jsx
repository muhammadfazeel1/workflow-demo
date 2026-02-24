import { useState, useEffect } from "react";
import { client, seed } from "../api/client.js";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/Card.jsx";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Alert } from "../components/ui/Alert.jsx";
import { FormField } from "../components/ui/FormField.jsx";
import { SelectField } from "../components/ui/SelectField.jsx";
import { SectionHeader } from "../components/ui/SectionHeader.jsx";

export default function RaiseRequest() {
  const [services, setServices] = useState([]);
  const [users, setUsers] = useState([]);
  const [selectedService, setSelectedService] = useState(null);
  const [formSchema, setFormSchema] = useState(null);
  const [formData, setFormData] = useState({});
  const [requestorId, setRequestorId] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [svc, usr] = await Promise.all([
          client.listServices(),
          seed.listUsers().catch(() => seed.users().then((r) => r?.users ?? [])),
        ]);
        if (cancelled) return;
        setServices(Array.isArray(svc) ? svc : []);
        setUsers(Array.isArray(usr) ? usr : (usr?.users ?? []));
      } catch {
        if (!cancelled) setServices([]);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!selectedService) {
      setFormSchema(null);
      setFormData({});
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const schema = await client.getServiceForm(selectedService);
        if (!cancelled) {
          setFormSchema(schema);
          setFormData({});
        }
      } catch {
        if (!cancelled) setFormSchema(null);
      }
    })();
    return () => { cancelled = true; };
  }, [selectedService]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus("");
    setLoading(true);
    try {
      const result = await client.createRequest({
        serviceId: selectedService == null ? "" : String(selectedService),
        requestorId: requestorId == null ? "" : String(requestorId),
        serviceFormData: formData && typeof formData === "object" ? formData : {},
      });
      const rid = result?.requestId != null ? String(result.requestId) : (result?.request?._id != null ? String(result.request._id) : "unknown");
      setStatus("Request created: " + rid);
      setFormData({});
    } catch (err) {
      const msg = err?.message && typeof err.message === "string" ? err.message : "Request failed";
      setStatus("Error: " + msg);
    } finally {
      setLoading(false);
    }
  };

  const renderField = (f) => {
    if (f.type === "number") {
      return (
        <Input
          type="number"
          value={formData[f.name] ?? ""}
          onChange={(e) => setFormData({ ...formData, [f.name]: Number(e.target.value) })}
          className="max-w-xs"
        />
      );
    }
    return (
      <Input
        type="text"
        value={formData[f.name] ?? ""}
        onChange={(e) => setFormData({ ...formData, [f.name]: e.target.value })}
        className="max-w-xs"
      />
    );
  };

  const isSuccess = status && !status.startsWith("Error");

  return (
    <div className="max-w-2xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Raise Request</h1>
        <p className="text-muted-foreground mt-1 text-sm">Submit a new request for a service.</p>
      </div>

      <Card>
        <form onSubmit={handleSubmit}>
          <CardHeader className="pb-4">
            <CardTitle>Request details</CardTitle>
            <p className="text-sm text-muted-foreground">Select service and requestor, then fill in the form fields.</p>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-6 sm:grid-cols-1">
              <SelectField
                label="Service"
                id="service"
                value={selectedService || ""}
                onChange={(v) => setSelectedService(v || null)}
                options={services}
                placeholder="-- Select service --"
                required
              />
              <SelectField
                label="Requestor"
                id="requestor"
                value={requestorId}
                onChange={setRequestorId}
                options={users}
                placeholder="-- Select requestor --"
                required
              />
            </div>

            {formSchema?.fields?.length > 0 && (
              <>
                <hr className="border-border" />
                <SectionHeader title="Form fields" />
                <div className="space-y-4">
                  {formSchema.fields.map((f) => (
                    <FormField key={f.name} label={f.label || f.name} htmlFor={f.name}>
                      {renderField(f)}
                    </FormField>
                  ))}
                </div>
              </>
            )}

            {status && (
              <Alert variant={isSuccess ? "success" : "error"}>
                {status}
              </Alert>
            )}

            <div className="flex gap-3 pt-2">
              <Button type="submit" disabled={!selectedService || !requestorId || loading}>
                {loading ? "Submitting…" : "Submit Request"}
              </Button>
            </div>
          </CardContent>
        </form>
      </Card>
    </div>
  );
}
