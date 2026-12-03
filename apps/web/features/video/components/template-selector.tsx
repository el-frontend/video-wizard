import type { CaptionTemplate } from '@/remotion/types';
import { SubtitleTemplateSelector } from './subtitle-template-selector';

export function TemplateSelector({
  selectedTemplate,
  onTemplateChange,
  disabled,
}: {
  selectedTemplate: CaptionTemplate;
  onTemplateChange: (template: CaptionTemplate) => void;
  disabled?: boolean;
}) {
  return (
    <SubtitleTemplateSelector
      value={selectedTemplate}
      onValueChange={onTemplateChange}
      disabled={disabled}
    />
  );
}
