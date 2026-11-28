import type { ReactNode } from 'react';
import type { TemplateDef } from '../model/types';
import { TITLE_TASK } from './TitleBlockTask';

// Μικρά εικονίδια με το χαρακτηριστικό προφίλ κάθε προτύπου.
const ICONS: Record<string, ReactNode> = {
  'title-block': <path d="M3 9H37V25H3Z M15 9V25 M3 17H37 M27 9V17" />,
  'notched-cube': <path d="M4 28V6h12v10h8V6h12v22Z" />,
  'stepped-block': <path d="M3 25V8H21V23H37V29H15V25Z" />,
  'bearing-block': (
    <>
      <path d="M3 29H13L11 26H29L27 29H37V22H27V12A7 7 0 0 0 13 12V22H3Z" />
      <circle cx="20" cy="12" r="3.5" />
    </>
  ),
  'cradle-block': <path d="M3 27V22H5V8H10A5 5 0 0 0 20 8H25V22H37V29H32V27Z" />,
  'bracket-2': <path d="M3 28V22H6V14L12 8H28L34 14V22H37V28Z" />,
  'linear-guide': <path d="M3 28H14.9V23.6H9.8V19.2H30.2V23.6H25.1V28H37V14.8H33.6V6H26.8V14.8H13.2V6H6.4V14.8H3Z" />,
  bunker: (
    <>
      <path d="M3 28V24L11 8H24L37 24V28Z" />
      <path d="M10 19H13V15H10Z" />
    </>
  ),
};

interface Props {
  /** Τα σχήματα· πριν από αυτά μπαίνει πάντα η εργασία «ΥΠΟΜΝΗΜΑ» (αριθμός 1). */
  templates: TemplateDef[];
  value: string;
  onChange: (id: string) => void;
}

export function TemplatePicker({ templates, value, onChange }: Props) {
  return (
    <div className="template-grid" role="radiogroup" aria-label="Έτοιμο σχήμα">
      {[TITLE_TASK, ...templates].map((t, i) => (
        <div key={t.id} data-template-id={t.id} className="template-item">
          <button
            type="button"
            role="radio"
            aria-checked={t.id === value}
            className="template-card"
            onClick={() => onChange(t.id)}
            title={t.description}
            aria-label={t.name}
          >
            <svg viewBox="0 0 40 32" width="40" height="32" aria-hidden="true">
              <g fill="var(--icon-fill)" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
                {ICONS[t.id]}
              </g>
            </svg>
            <span>{t.name}</span>
          </button>
          <span className="template-num" aria-hidden="true">
            {i + 1}
          </span>
        </div>
      ))}
    </div>
  );
}
