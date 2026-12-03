import { Upload } from 'lucide-react';

export function MediaFileInput({
  label,
  accept,
  selection,
  onChange,
  disabled,
}: {
  label: string;
  accept: string;
  selection?: string;
  onChange: (file: File | null) => void;
  disabled?: boolean;
}) {
  return (
    <label className="production-field">
      {label}
      <span className="production-file">
        <span aria-hidden="true">
          <Upload size={15} />
          Elegir archivo
        </span>
        <small aria-hidden="true">{selection || 'Ningún archivo seleccionado'}</small>
        <input
          type="file"
          aria-label={label}
          accept={accept}
          disabled={disabled}
          onChange={(event) => onChange(event.target.files?.[0] ?? null)}
        />
      </span>
    </label>
  );
}
