// Πρώτη εργασία: το υπόδειγμα υπομνήματος (160 × 50 mm) με τις διαστάσεις του. Δεν είναι 3D σχήμα·
// δείχνεται ως σχέδιο σε χαρτί, στη θέση της προβολής.

/** Το id της εργασίας στη λίστα (μπαίνει πρώτη, πριν από τα σχήματα). */
export const TITLE_TASK_ID = 'title-block';
export const TITLE_TASK = {
  id: TITLE_TASK_ID,
  name: 'ΥΠΟΜΝΗΜΑ',
  description: 'Υπόδειγμα υπομνήματος 160 × 50 mm, με τις διαστάσεις του.',
};

const W = 160;
const H = 50;
const M = 26; // περιθώριο γύρω από το υπόμνημα για τις διαστάσεις
const ARROW = 2.6;

/** Οριζόντια διάσταση από x1 ως x2 στο ύψος y, με γραμμές επέκτασης από το yFrom. */
function HDim({ x1, x2, y, yFrom, text }: { x1: number; x2: number; y: number; yFrom: number; text: string }) {
  const dir = y < yFrom ? -1 : 1;
  return (
    <g>
      <line x1={x1} y1={yFrom + dir} x2={x1} y2={y + dir * 1.5} />
      <line x1={x2} y1={yFrom + dir} x2={x2} y2={y + dir * 1.5} />
      <line x1={x1} y1={y} x2={x2} y2={y} />
      <path className="tb-arrow" d={`M${x1} ${y}l${ARROW} -0.8v1.6Z M${x2} ${y}l${-ARROW} -0.8v1.6Z`} />
      <text x={(x1 + x2) / 2} y={y - 1.2} textAnchor="middle">
        {text}
      </text>
    </g>
  );
}

/** Κάθετη διάσταση από y1 ως y2 στη θέση x, με γραμμές επέκτασης από το xFrom· το κείμενο από κάτω προς τα πάνω. */
function VDim({ y1, y2, x, xFrom, text }: { y1: number; y2: number; x: number; xFrom: number; text: string }) {
  return (
    <g>
      <line x1={xFrom - 1} y1={y1} x2={x - 1.5} y2={y1} />
      <line x1={xFrom - 1} y1={y2} x2={x - 1.5} y2={y2} />
      <line x1={x} y1={y1} x2={x} y2={y2} />
      <path className="tb-arrow" d={`M${x} ${y1}l-0.8 ${ARROW}h1.6Z M${x} ${y2}l-0.8 ${-ARROW}h1.6Z`} />
      <text x={x - 1.2} y={(y1 + y2) / 2} textAnchor="middle" transform={`rotate(-90 ${x - 1.2} ${(y1 + y2) / 2})`}>
        {text}
      </text>
    </g>
  );
}

/** Κείμενο μέσα σε κελί, κάθετα στο κέντρο της γραμμής του. */
const Label = ({ x, y, children }: { x: number; y: number; children: string }) => (
  <text className="tb-label" x={x} y={y} dominantBaseline="central">
    {children}
  </text>
);

export function TitleBlockTask() {
  const rows = [0, 10, 20, 30, 40];
  return (
    <div className="title-task">
      <svg viewBox={`${-M} ${-M + 6} ${W + 2 * M} ${H + 2 * M - 2}`} role="img" aria-label="Υπόδειγμα υπομνήματος 160 × 50 mm">
        <rect className="tb-paper" x={-M} y={-M + 6} width={W + 2 * M} height={H + 2 * M - 2} />
        <g className="tb-lines">
          <rect x={0} y={0} width={W} height={H} />
          <line x1={50} y1={0} x2={50} y2={H} />
          <line x1={110} y1={0} x2={110} y2={30} />
          <line x1={125} y1={30} x2={125} y2={H} />
          <line x1={0} y1={30} x2={W} y2={30} />
          {[10, 20].map((y) => (
            <line key={y} x1={0} y1={y} x2={110} y2={y} />
          ))}
          <line x1={0} y1={40} x2={50} y2={40} />
        </g>
        <g className="tb-text">
          {['ΟΝΟΜΑ', 'ΤΜΗΜΑ', 'ΤΑΞΗ', 'ΗΜ/ΝΙΑ', 'ΚΛΙΜΑΚΑ'].map((t, i) => (
            <Label key={t} x={2.5} y={rows[i] + 5}>
              {t}
            </Label>
          ))}
          <Label x={115} y={8}>
            ΣΧΟΛΗ
          </Label>
          <Label x={55} y={36}>
            ΘΕΜΑ
          </Label>
          <Label x={127.5} y={40}>
            ΑΡ. ΣΧΕΔΙΟΥ
          </Label>
        </g>
        <g className="tb-dims">
          <HDim x1={0} x2={50} y={-8} yFrom={0} text="50" />
          <HDim x1={50} x2={110} y={-8} yFrom={0} text="60" />
          <HDim x1={110} x2={160} y={-8} yFrom={0} text="50" />
          <HDim x1={0} x2={50} y={H + 8} yFrom={H} text="50" />
          <HDim x1={50} x2={125} y={H + 8} yFrom={H} text="75" />
          <HDim x1={125} x2={160} y={H + 8} yFrom={H} text="35" />
          <HDim x1={0} x2={160} y={H + 16} yFrom={H} text="160" />
          {rows.map((y) => (
            <VDim key={y} y1={y} y2={y + 10} x={-6} xFrom={0} text="10" />
          ))}
          <VDim y1={0} y2={H} x={-15} xFrom={0} text="50" />
        </g>
      </svg>
    </div>
  );
}
