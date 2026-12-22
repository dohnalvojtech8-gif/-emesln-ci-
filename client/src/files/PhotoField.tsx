import { Camera, FileText, X } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { Button, IconButton } from '../components';

/** Výběr jedné fotky nebo PDF ve formuláři; nahraje se až s uložením záznamu. */
export function PhotoField({ label, value, onChange }: { label: string; value: File | null; onChange: (file: File | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const url = useMemo(() => (value?.type.startsWith('image/') ? URL.createObjectURL(value) : null), [value]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  return (
    <div className="nd-photofield">
      {value ? (
        <>
          {url ? <img src={url} alt={label} /> : <FileText size={26} aria-hidden />}
          <span className="nd-photofield__name">{value.name}</span>
          <IconButton variant="ghost" label={`Odebrat: ${label}`} icon={<X size={18} />} onClick={() => onChange(null)} />
        </>
      ) : (
        <Button icon={<Camera size={16} />} onClick={() => input.current?.click()}>
          {label}: vyfotit nebo vybrat
        </Button>
      )}
      <input
        ref={input}
        type="file"
        hidden
        accept="image/*,application/pdf"
        aria-label={label}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onChange(file);
        }}
      />
    </div>
  );
}
