import { useState, useEffect } from "react";
import { client, admin } from "../api/client.js";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/Card.jsx";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Alert } from "../components/ui/Alert.jsx";
import { SelectField } from "../components/ui/SelectField.jsx";
import { SectionHeader } from "../components/ui/SectionHeader.jsx";

const FIELD_TYPES = ["text", "number", "select"];

export default function ServiceFormBuilder() {
  const [services, setServices] = useState([]);
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [statusValue, setStatusValue] = useState("active");
  const [fields, setFields] = useState([{ name: "field1", type: "text", required: false, label: "", options: "" }]);
  const [status, setStatus] = useState({ type: "", text: "" });

  useEffect(() => {
    (async () => {
      try {
        const list = await client.listServices();
        setServices(Array.isArray(list) ? list : []);
      } catch {
        setServices([]);
      }
    })();
  }, []);

  useEffect(() => {
    if (!selectedServiceId) return;
    (async () => {
      try {
        const service = await admin.getService(selectedServiceId);
        setName(service?.name ?? "");
        setDescription(service?.description ?? "");
        setStatusValue(service?.status ?? "active");
        const f = service?.formSchema?.fields;
        setFields(Array.isArray(f) && f.length ? f.map((fld) => ({
          name: fld.name ?? "",
          type: fld.type ?? "text",
          required: !!fld.required,
          label: fld.label ?? fld.name ?? "",
          options: Array.isArray(fld.options) ? fld.options.join(", ") : (fld.options ?? ""),
        })) : [{ name: "field1", type: "text", required: false, label: "", options: "" }]);
      } catch {
        setStatus({ type: "error", text: "Failed to load service" });
      }
    })();
  }, [selectedServiceId]);

  const setStatusSuccess = (text) => setStatus({ type: "success", text });
  const setStatusError = (text) => setStatus({ type: "error", text });

  const updateField = (index, key, value) => {
    const next = [...fields];
    next[index] = { ...next[index], [key]: value };
    setFields(next);
  };

  const addField = () => {
    setFields([...fields, { name: "field" + (fields.length + 1), type: "text", required: false, label: "", options: "" }]);
  };

  const removeField = (index) => {
    setFields(fields.filter((_, i) => i !== index));
  };

  const buildFormSchema = () => {
    return {
      fields: fields.filter((f) => f.name?.trim()).map((f) => {
        const field = {
          name: f.name.trim(),
          type: f.type || "text",
          required: !!f.required,
        };
        if (f.label?.trim()) field.label = f.label.trim();
        if (f.type === "select" && f.options?.trim()) {
          field.options = f.options.split(",").map((s) => s.trim()).filter(Boolean);
        }
        return field;
      }),
    };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus({ type: "", text: "" });
    if (!name?.trim()) {
      setStatusError("Name is required.");
      return;
    }
    try {
      if (selectedServiceId) {
        await admin.updateService(selectedServiceId, {
          name: name.trim(),
          description,
          status: statusValue,
        });
        setStatusSuccess("Service updated successfully.");
      } else {
        await admin.createService({ name: name.trim(), description, status: statusValue, formSchema: buildFormSchema() });
        setStatusSuccess("Service created successfully.");
      }
      const list = await client.listServices();
      setServices(Array.isArray(list) ? list : []);
      if (!selectedServiceId) {
        setName("");
        setDescription("");
        setStatusValue("active");
        setFields([{ name: "field1", type: "text", required: false, label: "", options: "" }]);
      }
    } catch (err) {
      setStatusError(err?.message || "Create failed");
    }
  };

  return (
    <div className="max-w-4xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Service Builder</h1>
        <p className="text-muted-foreground mt-1 text-sm">Create and manage services with form schemas.</p>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle>Existing services</CardTitle>
          <p className="text-sm text-muted-foreground">Select to load and view; create new below.</p>
        </CardHeader>
        <CardContent>
          <SelectField
            label="View existing service"
            id="existing-service"
            value={selectedServiceId}
            onChange={(v) => {
              setSelectedServiceId(v);
              if (!v) {
                setName("");
                setDescription("");
                setStatusValue("active");
                setFields([{ name: "field1", type: "text", required: false, label: "", options: "" }]);
              }
            }}
            options={services}
            placeholder="-- None selected --"
            className="max-w-xs"
          />
        </CardContent>
      </Card>

      <Card>
        <form onSubmit={handleSubmit}>
          <CardHeader className="pb-4">
            <CardTitle>Create new service</CardTitle>
            <p className="text-sm text-muted-foreground">Define service name and form schema fields.</p>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <label className="text-sm font-medium">Service name</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Demo Service"
                required
                className="max-w-md"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Description</label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short description (optional)"
                className="max-w-md"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Status</label>
              <select
                value={statusValue}
                onChange={(e) => setStatusValue(e.target.value)}
                className="flex h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>

            <hr className="border-border" />
            <SectionHeader title="Form schema – fields" description="Define the fields for the service request form" />

            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/50">
                    <th className="px-4 py-3 text-left font-medium">Name</th>
                    <th className="px-4 py-3 text-left font-medium">Label</th>
                    <th className="px-4 py-3 text-left font-medium">Type</th>
                    <th className="px-4 py-3 text-left font-medium">Required</th>
                    <th className="px-4 py-3 text-left font-medium">Options (select)</th>
                    <th className="px-4 py-3 text-left font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {fields.map((f, i) => (
                    <tr key={i} className="border-b border-border last:border-0 hover:bg-muted/30">
                      <td className="px-4 py-2">
                        <Input
                          value={f.name}
                          onChange={(e) => updateField(i, "name", e.target.value)}
                          placeholder="name"
                          className="h-8 w-32"
                        />
                      </td>
                      <td className="px-4 py-2">
                        <Input
                          value={f.label}
                          onChange={(e) => updateField(i, "label", e.target.value)}
                          placeholder="label"
                          className="h-8 w-28"
                        />
                      </td>
                      <td className="px-4 py-2">
                        <select
                          value={f.type}
                          onChange={(e) => updateField(i, "type", e.target.value)}
                          className="flex h-8 rounded-md border border-input bg-transparent px-2 text-sm"
                        >
                          {FIELD_TYPES.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-2">
                        <input
                          type="checkbox"
                          checked={!!f.required}
                          onChange={(e) => updateField(i, "required", e.target.checked)}
                          className="h-4 w-4 rounded border-input"
                        />
                      </td>
                      <td className="px-4 py-2">
                        <Input
                          value={f.options}
                          onChange={(e) => updateField(i, "options", e.target.value)}
                          placeholder="a, b, c"
                          disabled={f.type !== "select"}
                          className="h-8 w-28"
                        />
                      </td>
                      <td className="px-4 py-2">
                        <Button type="button" variant="outline" size="sm" onClick={() => removeField(i)}>
                          Remove
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Button type="button" variant="outline" onClick={addField}>
              Add field
            </Button>

            {status.text && (
              <Alert variant={status.type === "error" ? "error" : "success"}>
                {status.text}
              </Alert>
            )}

            <div className="flex gap-3 pt-2">
              <Button type="submit">Create service</Button>
            </div>
          </CardContent>
        </form>
      </Card>
    </div>
  );
}
