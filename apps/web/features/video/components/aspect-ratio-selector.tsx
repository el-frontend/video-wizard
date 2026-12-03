import { ASPECT_RATIO_CONFIG, ASPECT_RATIO_OPTIONS, type AspectRatio } from '../lib/aspect-ratios';

export function AspectRatioSelector({
  selected,
  onChange,
  disabled = false,
  className,
}: {
  selected: AspectRatio;
  onChange: (ratio: AspectRatio) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label className={'production-field ' + (className ?? '')}>
      Formato de salida
      <select
        value={selected}
        onChange={(event) => onChange(event.target.value as AspectRatio)}
        disabled={disabled}
      >
        {ASPECT_RATIO_OPTIONS.map((ratio) => {
          const { label, width, height } = ASPECT_RATIO_CONFIG[ratio];
          return (
            <option key={ratio} value={ratio}>
              {label} · {ratio} · {width} × {height}
            </option>
          );
        })}
      </select>
    </label>
  );
}
