import type { SubtitleTemplate } from '../types';

const templates: Record<SubtitleTemplate, string> = {
  viral: 'Viral',
  minimal: 'Minimalista',
  modern: 'Moderna',
  default: 'Clásica',
  highlight: 'Palabra destacada',
  colorshift: 'Cambio de color',
  hormozi: 'Hormozi',
  mrbeast: 'MrBeast',
  mrbeastemoji: 'MrBeast con emojis',
};

export function SubtitleTemplateSelector({
  value,
  onValueChange,
  className,
  label = 'Plantilla de subtítulos',
  showLabel = true,
  disabled = false,
}: {
  value: SubtitleTemplate;
  onValueChange: (template: SubtitleTemplate) => void;
  className?: string;
  label?: string;
  showLabel?: boolean;
  disabled?: boolean;
}) {
  return (
    <label className={'production-field ' + (className ?? '')}>
      <span className={showLabel ? undefined : 'sr-only'}>{label}</span>
      <select
        value={value}
        onChange={(event) => onValueChange(event.target.value as SubtitleTemplate)}
        disabled={disabled}
      >
        {Object.entries(templates).map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
