export default function JsonEditor({ value, onChange, placeholder = "{}", rows = 12 }) {
  let str = typeof value === "string" ? value : (value != null ? JSON.stringify(value, null, 2) : "");
  if (str === undefined) str = "";

  const handleChange = (e) => onChange(e.target.value);

  return (
    <textarea
      value={str}
      onChange={handleChange}
      placeholder={placeholder}
      rows={rows}
      style={{ width: "100%", fontFamily: "monospace", fontSize: 13 }}
    />
  );
}
