import { formatNumber as f } from '../lib/format';
import { bearingSolid, boxUnion, circlePolygon, extrudeProfile, type Pt2 } from './geometry';
import type { DimSpec, Issue, Part, PartGeometry, TemplateDef, Vec3 } from './types';

const PX: Vec3 = [1, 0, 0];
const NX: Vec3 = [-1, 0, 0];
const PY: Vec3 = [0, 1, 0];
const NY: Vec3 = [0, -1, 0];
const PZ: Vec3 = [0, 0, 1];
const NZ: Vec3 = [0, 0, -1];

const issue = (fields: string[], message: string): Issue => ({ fields, message });

const linear = (
  id: string,
  value: number,
  a: Vec3,
  b: Vec3,
  offsets: Vec3[],
  overall = false,
): DimSpec => ({ kind: 'linear', id, value, a, b, offsets, overall });

/** Συνολικές διαστάσεις μήκος × βάθος × ύψος για κομμάτι με γωνία στο (0,0,0). */
function overallDims(L: number, W: number, H: number, heightSide: 'left' | 'right'): DimSpec[] {
  return [
    linear('L', L, [0, 0, 0], [L, 0, 0], [NZ, NY], true),
    linear('W', W, [L, 0, 0], [L, W, 0], [NZ, PX], true),
    heightSide === 'right'
      ? linear('H', H, [L, 0, 0], [L, 0, H], [PX, NY], true)
      : linear('H', H, [0, 0, 0], [0, 0, H], [NX, NY], true),
  ];
}

const part = (g: PartGeometry, extra: Omit<Part, keyof PartGeometry>): Part => ({ ...g, ...extra });

// ---------------------------------------------------------------------------
// 1. Κύβος με εγκοπή (εγκοπή στο κέντρο του μήκους, ανοιχτή πάνω και μπροστά)
// ---------------------------------------------------------------------------
const notchedCube: TemplateDef = {
  id: 'notched-cube',
  name: 'ΚΥΒΟΣ',
  defaultScale: { kind: 'enlarge', n: 3 },
  description: 'Εγκοπή στο κέντρο του μήκους, ανοιχτή πάνω και μπροστά.',
  params: [
    { key: 'L', label: 'Μήκος', axis: 'X', defaultValue: 30 },
    { key: 'W', label: 'Βάθος', axis: 'Y', defaultValue: 20 },
    { key: 'H', label: 'Ύψος', axis: 'Z', defaultValue: 20 },
    { key: 'nw', label: 'Πλάτος εγκοπής', axis: 'X', defaultValue: 12 },
    { key: 'nd', label: 'Βάθος εγκοπής προς τα μέσα', axis: 'Y', defaultValue: 9 },
    { key: 'nt', label: 'Βάθος εγκοπής από την κορυφή', axis: 'Z', defaultValue: 13 },
  ],
  validate: ({ L, W, H, nw, nd, nt }) => {
    const out: Issue[] = [];
    if (nw >= L)
      out.push(
        issue(['nw', 'L'], `Το πλάτος εγκοπής (${f(nw)}) πρέπει να είναι μικρότερο από το μήκος (${f(L)}), ώστε να μένει υλικό αριστερά και δεξιά.`),
      );
    if (nd >= W)
      out.push(
        issue(['nd', 'W'], `Το βάθος εγκοπής προς τα μέσα (${f(nd)}) πρέπει να είναι μικρότερο από το βάθος του κομματιού (${f(W)}), ώστε να μένει πίσω τοίχος.`),
      );
    if (nt >= H)
      out.push(
        issue(['nt', 'H'], `Το βάθος εγκοπής από την κορυφή (${f(nt)}) πρέπει να είναι μικρότερο από το ύψος (${f(H)}), ώστε να μένει πάτωμα.`),
      );
    return out;
  },
  build: ({ L, W, H, nw, nd, nt }) => {
    const x0 = (L - nw) / 2;
    const x1 = x0 + nw;
    const zf = H - nt;
    const g = boxUnion([
      { min: [0, 0, 0], max: [L, W, zf] }, // πάτωμα
      { min: [0, 0, zf], max: [x0, W, H] }, // αριστερό τοιχάκι
      { min: [x1, 0, zf], max: [L, W, H] }, // δεξί τοιχάκι
      { min: [x0, nd, zf], max: [x1, W, H] }, // πίσω τοίχος
    ]);
    return part(g, {
      dims: [
        ...overallDims(L, W, H, 'right'),
        linear('nw', nw, [x0, 0, H], [x1, 0, H], [PZ, NY]),
        linear('nd', nd, [x1, 0, H], [x1, nd, H], [PZ, PX]),
        linear('nt', nt, [x1, 0, zf], [x1, 0, H], [PX, NY]),
      ],
      circles: [],
      info: [
        { label: 'Υλικό αριστερά και δεξιά της εγκοπής', value: x0, unit: 'mm' },
        { label: 'Πάχος πατώματος', value: zf, unit: 'mm' },
        { label: 'Πάχος πίσω τοίχου', value: W - nd, unit: 'mm' },
      ],
    });
  },
};

// ---------------------------------------------------------------------------
// 2. Έδρανο με χελιδονοουρά (βάση με χελιδονοουρά, ορθοστάτης με R, οπή άξονα, οπή λίπανσης)
// ---------------------------------------------------------------------------
const bearingBlock: TemplateDef = {
  id: 'bearing-block',
  name: 'ΕΞΑΡΤΗΜΑ',
  description: 'Βάση με χελιδονοουρά από κάτω, ορθοστάτης με καμπύλη κορυφή, οπή άξονα και οπή λίπανσης.',
  params: [
    { key: 'L', label: 'Μήκος βάσης', axis: 'X', defaultValue: 100 },
    { key: 'W', label: 'Βάθος', axis: 'Y', defaultValue: 80 },
    { key: 'H', label: 'Ύψος βάσης', axis: 'Z', defaultValue: 20 },
    { key: 'Hax', label: 'Ύψος άξονα οπής από κάτω', axis: 'Z', defaultValue: 50 },
    { key: 'R', label: 'Ακτίνα κορυφής R', defaultValue: 20 },
    { key: 'Db', label: 'Διάμετρος οπής άξονα Ø', defaultValue: 20 },
    { key: 'Gt', label: 'Χελιδονοουρά: πλάτος μέσα (πάνω)', axis: 'X', defaultValue: 80 },
    { key: 'Gb', label: 'Χελιδονοουρά: άνοιγμα (κάτω)', axis: 'X', defaultValue: 60 },
    { key: 'Gd', label: 'Χελιδονοουρά: βάθος', axis: 'Z', defaultValue: 10 },
    { key: 'Do', label: 'Διάμετρος οπής λίπανσης Ø', defaultValue: 4 },
    { key: 'yo', label: 'Οπή λίπανσης από μπροστά', axis: 'Y', defaultValue: 40 },
  ],
  validate: ({ L, W, H, Hax, R, Db, Gt, Gb, Gd, Do, yo }) => {
    const out: Issue[] = [];
    if (2 * R >= L)
      out.push(issue(['R', 'L'], `Ο ορθοστάτης (πλάτος 2 × R = ${f(2 * R)}) πρέπει να είναι στενότερος από τη βάση (${f(L)}).`));
    if (Gt >= L || Gb >= L)
      out.push(issue(['Gt', 'Gb', 'L'], `Η χελιδονοουρά πρέπει να είναι στενότερη από το μήκος της βάσης (${f(L)}).`));
    if (Gd >= H)
      out.push(issue(['Gd', 'H'], `Το βάθος της χελιδονοουράς (${f(Gd)}) πρέπει να είναι μικρότερο από το ύψος της βάσης (${f(H)}).`));
    if (Db / 2 >= R)
      out.push(issue(['Db', 'R'], `Η οπή του άξονα (Ø${f(Db)}) πρέπει να είναι μικρότερη από την κορυφή (Ø${f(2 * R)}), ώστε να μένει τοίχωμα.`));
    if (Hax - Db / 2 <= H)
      out.push(issue(['Hax', 'Db', 'H'], `Η οπή του άξονα κατεβαίνει μέσα στη βάση: το ύψος άξονα (${f(Hax)}) μείον τη μισή διάμετρο (${f(Db / 2)}) πρέπει να ξεπερνά το ύψος βάσης (${f(H)}).`));
    if (Do >= Db)
      out.push(issue(['Do', 'Db'], `Η οπή λίπανσης (Ø${f(Do)}) πρέπει να είναι μικρότερη από την οπή του άξονα (Ø${f(Db)}).`));
    if (Do > R / 2)
      out.push(issue(['Do', 'R'], `Η οπή λίπανσης (Ø${f(Do)}) είναι πολύ μεγάλη για κορυφή R${f(R)}· μέγιστο Ø${f(R / 2)}.`));
    if (yo - Do / 2 <= 0 || yo + Do / 2 >= W)
      out.push(issue(['yo', 'Do', 'W'], `Η οπή λίπανσης πρέπει να είναι μέσα στο βάθος: θέση από ${f(Do / 2)} έως ${f(W - Do / 2)}.`));
    return out;
  },
  build: ({ L, W, H, Hax, R, Db, Gt, Gb, Gd, Do, yo }) => {
    const xc = L / 2;
    const a = Do / 2;
    const g = bearingSolid({ L, W, H, Hax, R, r: Db / 2, Gt, Gb, Gd, a, yo });
    const Ht = Hax + R;
    return part(
      g,
      {
        dims: [
          linear('L', L, [0, 0, 0], [L, 0, 0], [NZ, NY], true),
          linear('W', W, [L, 0, 0], [L, W, 0], [NZ, PX], true),
          linear('Ht', Ht, [L, 0, 0], [L, 0, Ht], [PX, NY], true),
          linear('H', H, [0, 0, 0], [0, 0, H], [NX, NY]),
          linear('Hax', Hax, [0, 0, 0], [0, 0, Hax], [NX, NY]),
          linear('Gb', Gb, [xc - Gb / 2, 0, 0], [xc + Gb / 2, 0, 0], [NZ, NY]),
          linear('Gt', Gt, [xc - Gt / 2, 0, Gd], [xc + Gt / 2, 0, Gd], [NZ, NY]),
          linear('Gd', Gd, [xc + Gt / 2, 0, 0], [xc + Gt / 2, 0, Gd], [PX, NY]),
          { kind: 'radius', id: 'R', value: R, center: [xc, 0, Hax], axis: PY, dir: [-Math.SQRT1_2, 0, Math.SQRT1_2], overall: false },
          { kind: 'diameter', id: 'Db', value: Db, center: [xc, 0, Hax], axis: PY, overall: false },
          { kind: 'diameter', id: 'Do', value: Do, center: [xc, yo, Ht], axis: PZ, overall: false },
          linear('yo', yo, [xc, 0, Ht], [xc, yo, Ht], [PZ, NX]),
        ],
        circles: [
          { center: [xc, 0, Hax], axis: PY, radius: Db / 2, length: W },
          { center: [xc, yo, Hax + Db / 2], axis: PZ, radius: a, length: R - Db / 2 },
        ],
        info: [
          { label: 'Πλάτος ορθοστάτη (2 × R)', value: 2 * R, unit: 'mm' },
          { label: 'Συνολικό ύψος', value: Ht, unit: 'mm' },
          { label: 'Τοίχωμα γύρω από την οπή άξονα', value: R - Db / 2, unit: 'mm' },
          { label: 'Υλικό πάνω από τη χελιδονοουρά', value: H - Gd, unit: 'mm' },
        ],
      },
    );
  },
};

// ---------------------------------------------------------------------------
// 3. Κλιμακωτό κομμάτι: πίσω φτερό, κολόνα και χαμηλό σκαλοπάτι
// ---------------------------------------------------------------------------
const steppedBlock: TemplateDef = {
  id: 'stepped-block',
  name: 'ΤΕΤΡΙΣ',
  defaultScale: { kind: 'enlarge', n: 3 },
  description: 'Πίσω φτερό αριστερά (κρεμασμένο από την κορυφή, με κενό από κάτω), ψηλή κολόνα και χαμηλό σκαλοπάτι δεξιά.',
  params: [
    { key: 'P', label: 'Πίσω μήκος (φτερό + κολόνα)', axis: 'X', defaultValue: 20 },
    { key: 'Wc', label: 'Πλάτος κολόνας', axis: 'X', defaultValue: 3 },
    { key: 'Ls', label: 'Μήκος σκαλοπατιού', axis: 'X', defaultValue: 15 },
    { key: 'D', label: 'Βάθος', axis: 'Y', dim: 'W', defaultValue: 15 },
    { key: 'Dw', label: 'Βάθος φτερού', axis: 'Y', defaultValue: 3 },
    { key: 'Hs', label: 'Ύψος σκαλοπατιού', axis: 'Z', defaultValue: 5 },
    { key: 'Hu', label: 'Κολόνα πάνω από το σκαλοπάτι', axis: 'Z', defaultValue: 10 },
    { key: 'Hw', label: 'Ύψος φτερού', axis: 'Z', defaultValue: 13 },
  ],
  validate: ({ P, Wc, D, Dw, Hs, Hu, Hw }) => {
    const out: Issue[] = [];
    if (Hw > Hs + Hu)
      out.push(issue(['Hw', 'Hs', 'Hu'], `Το φτερό (${f(Hw)}) κρέμεται από την κορυφή της κολόνας και δεν μπορεί να είναι ψηλότερο από αυτήν (${f(Hs + Hu)}).`));
    if (Wc >= P)
      out.push(issue(['Wc', 'P'], `Το πλάτος της κολόνας (${f(Wc)}) πρέπει να είναι μικρότερο από το πίσω μήκος (${f(P)}), ώστε να μένει φτερό.`));
    if (Dw >= D)
      out.push(issue(['Dw', 'D'], `Το βάθος του φτερού (${f(Dw)}) πρέπει να είναι μικρότερο από το βάθος (${f(D)}).`));
    return out;
  },
  build: ({ P, Wc, Ls, D, Dw, Hs, Hu, Hw }) => {
    const x1 = P - Wc; // φτερό 0..x1, κολόνα x1..P, σκαλοπάτι P..P+Ls
    const Hc = Hs + Hu;
    const L = P + Ls;
    const Ht = Hc;
    const zw = Hc - Hw; // το φτερό ξεκινά από την κορυφή και αφήνει κενό zw από κάτω
    const g = boxUnion([
      { min: [0, D - Dw, zw], max: [x1, D, Hc] },
      { min: [x1, 0, 0], max: [P, D, Hc] },
      { min: [P, 0, 0], max: [L, D, Hs] },
    ]);
    return part(g, {
      dims: [
        // μήκος στο ύψος του κάτω άκρου του φτερού: και τα δύο άκρα πέφτουν πάνω στο σχήμα
        linear('L', L, [0, D, Math.min(zw, Hs)], [L, D, Math.min(zw, Hs)], [NZ, PY], true),
        linear('W', D, [L, 0, 0], [L, D, 0], [NZ, PX], true),
        // ύψος στην μπροστινή δεξιά ακμή της κολόνας: στα δεξιά, όχι πάνω από το φτερό
        linear('Ht', Ht, [P, 0, 0], [P, 0, Ht], [PX, NY], true),
        linear('P', P, [0, D, Ht], [P, D, Ht], [PZ, PY]),
        linear('Wc', Wc, [x1, 0, Hc], [P, 0, Hc], [PZ, NY]),
        linear('Ls', Ls, [P, 0, 0], [L, 0, 0], [NZ, NY]),
        linear('Hs', Hs, [L, 0, 0], [L, 0, Hs], [PX, NY]),
        linear('Hu', Hu, [P, D, Hs], [P, D, Hc], [PX, PY]),
        linear('Hw', Hw, [0, D - Dw, zw], [0, D - Dw, Hc], [NX, NY]),
        linear('Dw', Dw, [0, D - Dw, Hc], [0, D, Hc], [PZ, NX]),
      ],
      circles: [],
      info: [
        { label: 'Μήκος φτερού', value: x1, unit: 'mm' },
        { label: 'Ύψος κολόνας', value: Hc, unit: 'mm' },
        { label: 'Κενό κάτω από το φτερό', value: zw, unit: 'mm' },
        { label: 'Συνολικό μήκος', value: L, unit: 'mm' },
      ],
    });
  },
};

// ---------------------------------------------------------------------------
// 4. Υποδοχέας (βάση με πατούρα δεξιά, ορθοστάτης με ημικυκλικό αυλάκι, οπή στη βάση)
// ---------------------------------------------------------------------------
const GROOVE = 32;
const HOLE = 48;

const cradleBlock: TemplateDef = {
  id: 'cradle-block',
  name: 'ΥΠΟΔΟΧΕΑΣ',
  defaultScale: { kind: 'enlarge', n: 2 },
  description: 'Βάση με πατούρα στο δεξί άκρο, ορθοστάτης πίσω αριστερά με ημικυκλικό αυλάκι, κατακόρυφη οπή στη βάση.',
  params: [
    { key: 'La', label: 'Μήκος βάσης (χωρίς την πατούρα)', axis: 'X', defaultValue: 70 },
    { key: 'Lf', label: 'Μήκος πατούρας (δεξιά)', axis: 'X', defaultValue: 12 },
    { key: 'W', label: 'Βάθος', axis: 'Y', defaultValue: 50 },
    { key: 'Hb', label: 'Πάχος βάσης', axis: 'Z', defaultValue: 10 },
    { key: 'Hf', label: 'Ύψος στην πατούρα', axis: 'Z', defaultValue: 12 },
    { key: 'Hp', label: 'Ύψος ορθοστάτη πάνω από τη βάση', axis: 'Z', defaultValue: 26 },
    { key: 'Wp', label: 'Μήκος ορθοστάτη', axis: 'Y', defaultValue: 45 },
    { key: 'Ws', label: 'Τοίχωμα δίπλα στο αυλάκι', axis: 'X', defaultValue: 6 },
    { key: 'Dg', label: 'Διάμετρος αυλακιού Ø', defaultValue: 20 },
    { key: 'Dh', label: 'Διάμετρος οπής Ø', defaultValue: 10 },
    { key: 'xh', label: 'Οπή από τη δεξιά άκρη', axis: 'X', defaultValue: 25 },
    { key: 'yh', label: 'Οπή από μπροστά', axis: 'Y', defaultValue: 25 },
  ],
  validate: ({ La, Lf, W, Hb, Hf, Hp, Wp, Ws, Dg, Dh, xh, yh }) => {
    const out: Issue[] = [];
    const Pw = 2 * Ws + Dg;
    const hx = La + Lf - xh;
    if (Hb >= Hf)
      out.push(issue(['Hb', 'Hf'], `Το ύψος στην πατούρα (${f(Hf)}) πρέπει να είναι μεγαλύτερο από το πάχος της βάσης (${f(Hb)}).`));
    if (Wp >= W)
      out.push(issue(['Wp', 'W'], `Ο ορθοστάτης (${f(Wp)}) πρέπει να είναι κοντύτερος από το βάθος (${f(W)}).`));
    if (Pw >= La)
      out.push(issue(['Ws', 'Dg', 'La'], `Ο ορθοστάτης (πλάτος ${f(Pw)}) πρέπει να είναι στενότερος από τη βάση (${f(La)}).`));
    if (Dg / 2 >= Hp)
      out.push(issue(['Dg', 'Hp'], `Το αυλάκι (βάθος ${f(Dg / 2)}) πρέπει να είναι ρηχότερο από το ύψος του ορθοστάτη (${f(Hp)}).`));
    if (hx - Dh / 2 <= Pw || hx + Dh / 2 >= La)
      out.push(issue(['xh', 'Dh'], `Η οπή πρέπει να είναι ανάμεσα στον ορθοστάτη και την πατούρα: από τη δεξιά άκρη ${f(Lf + Dh / 2)} έως ${f(La + Lf - Pw - Dh / 2)}.`));
    if (yh - Dh / 2 <= 0 || yh + Dh / 2 >= W)
      out.push(issue(['yh', 'Dh', 'W'], `Η οπή πρέπει να είναι μέσα στο βάθος: από μπροστά ${f(Dh / 2)} έως ${f(W - Dh / 2)}.`));
    return out;
  },
  build: ({ La, Lf, W, Hb, Hf, Hp, Wp, Ws, Dg, Dh, xh, yh }) => {
    const L = La + Lf;
    const Zb = Hf - Hb; // το κάτω μέρος της βάσης· η πατούρα κατεβαίνει ως το 0
    const Pw = 2 * Ws + Dg;
    const Ht = Hf + Hp;
    const y0 = W - Wp; // ο ορθοστάτης πατά στην πίσω αριστερή γωνία
    const xc = Ws + Dg / 2;
    const hx = L - xh;
    const hole = circlePolygon(hx, yh, Dh / 2, HOLE);

    // Τρία κομμάτια βάσης που ακουμπούν ακριβώς (βάση με την οπή, πάνω και κάτω μέρος της πατούρας)·
    // οι κοινές τους έδρες αφαιρούνται, ώστε να μένει μία κλειστή επιφάνεια.
    const base = extrudeProfile({ outer: [[0, 0], [La, 0], [La, W], [0, W]], holes: [hole] }, Hb, (u, v, w) => [u, v, Zb + w]);
    const upper = boxUnion([{ min: [La, 0, Zb], max: [L, W, Hf] }]);
    const foot = boxUnion([{ min: [La, 0, 0], max: [L, W, Zb] }]);
    const eps = 1e-6;
    const inner = (t: Float32Array, i: number) => {
      const xs = [t[i], t[i + 3], t[i + 6]];
      const zs = [t[i + 2], t[i + 5], t[i + 8]];
      const atLa = xs.every((x) => Math.abs(x - La) < eps) && zs.every((z) => z > Zb - eps);
      const atZb = zs.every((z) => Math.abs(z - Zb) < eps) && xs.every((x) => x > La - eps);
      return atLa || atZb;
    };
    const keep = (t: Float32Array) => {
      const out: number[] = [];
      for (let i = 0; i < t.length; i += 9) if (!inner(t, i)) out.push(...t.subarray(i, i + 9));
      return out;
    };

    // Ορθοστάτης: προφίλ (x, z) με το ημικυκλικό αυλάκι, εξωθημένο κατά Y από πίσω προς τα μπροστά.
    const arc: Pt2[] = Array.from({ length: GROOVE + 1 }, (_, i) => {
      const t = (-Math.PI * i) / GROOVE;
      return [xc + (Dg / 2) * Math.cos(t), Ht + (Dg / 2) * Math.sin(t)];
    });
    const profile: Pt2[] = [[0, Hf], [Pw, Hf], [Pw, Ht], ...arc, [0, Ht]];
    const smooth = profile.map((_, i) => i > 3 && i < 3 + GROOVE);
    const post = extrudeProfile({ outer: profile, holes: [], smooth }, Wp, (u, v, w) => [u, W - w, v]);

    const triangles = new Float32Array([...keep(base.triangles), ...keep(upper.triangles), ...keep(foot.triangles), ...post.triangles]);

    // Ακμές: μόνο οι πραγματικές. Ο ορθοστάτης είναι στο ίδιο επίπεδο με την αριστερή και την πίσω
    // έδρα της βάσης, οπότε εκεί δεν υπάρχει ακμή ανάμεσά τους.
    const edges: number[] = [];
    const line = (a: Vec3, b: Vec3) => edges.push(...a, ...b);
    const side: Pt2[] = [[0, Zb], [La, Zb], [La, 0], [L, 0], [L, Hf], [0, Hf]];
    side.forEach(([x, z], i) => {
      const [x2, z2] = side[(i + 1) % side.length];
      line([x, 0, z], [x2, 0, z2]);
      if (i === side.length - 2) line([Pw, W, Hf], [L, W, Hf]);
      else if (i !== side.length - 1) line([x, W, z], [x2, W, z2]);
      line([x, 0, z], [x, i === side.length - 1 ? y0 : W, z]);
    });
    line([0, W, Hf], [0, W, Zb]);
    for (const [loop, z] of [[hole, Hf], [hole, Zb]] as const)
      loop.forEach(([x, y], i) => {
        const [x2, y2] = loop[(i + 1) % loop.length];
        line([x, y, z], [x2, y2, z]);
      });
    profile.forEach(([x, z], i) => {
      const [x2, z2] = profile[(i + 1) % profile.length];
      line([x, y0, z], [x2, y0, z2]);
      if (i !== 0) line([x, W, z], [x2, W, z2]);
      if (i !== 0 && !smooth[i]) line([x, y0, z], [x, W, z]);
    });

    return part(
      { triangles, edges: new Float32Array(edges), bbox: { min: [0, 0, 0], max: [L, W, Ht] } },
      {
        dims: [
          linear('La', La, [0, 0, Zb], [La, 0, Zb], [NZ, NY]),
          linear('Lf', Lf, [La, 0, 0], [L, 0, 0], [NZ, NY]),
          linear('W', W, [L, 0, 0], [L, W, 0], [NZ, PX], true),
          linear('Hf', Hf, [L, 0, 0], [L, 0, Hf], [PX, NY]),
          linear('Hb', Hb, [0, 0, Zb], [0, 0, Hf], [NX, NY]),
          linear('Hp', Hp, [Pw, W, Hf], [Pw, W, Ht], [PX, PY]),
          linear('Wp', Wp, [0, y0, Ht], [0, W, Ht], [PZ, NX]),
          linear('Ws', Ws, [0, W, Ht], [Ws, W, Ht], [PZ, PY]),
          linear('Dg', Dg, [Ws, W, Ht], [Ws + Dg, W, Ht], [PZ, PY]),
          linear('Ws2', Ws, [Ws + Dg, W, Ht], [Pw, W, Ht], [PZ, PY]),
          { kind: 'diameter', id: 'Dh', value: Dh, center: [hx, yh, Hf], axis: PZ, overall: false },
          linear('xh', xh, [hx, yh, Hf], [L, yh, Hf], [PZ, PY]),
          linear('yh', yh, [hx, 0, Hf], [hx, yh, Hf], [PZ, PX]),
        ],
        circles: [{ center: [hx, yh, Zb], axis: PZ, radius: Dh / 2, length: Hb }],
        info: [
          { label: 'Συνολικό μήκος', value: L, unit: 'mm' },
          { label: 'Συνολικό ύψος', value: Ht, unit: 'mm' },
          { label: 'Πλάτος ορθοστάτη', value: Pw, unit: 'mm' },
          { label: 'Βάθος αυλακιού', value: Dg / 2, unit: 'mm' },
        ],
      },
    );
  },
};

// ---------------------------------------------------------------------------
// 5. Οχυρωματικό έργο (βάση, κόλουρο πρίσμα με κεκλιμένες πλευρές, ορθογώνια σήραγγα από πλευρά σε πλευρά)
// ---------------------------------------------------------------------------
const bunker: TemplateDef = {
  id: 'bunker',
  name: 'ΟΧΥΡΩΜΑΤΙΚΟ ΕΡΓΟ',
  defaultScale: { kind: 'enlarge', n: 3 },
  description: 'Βάση με κόλουρο πρίσμα από πάνω (κεκλιμένες πλευρές αριστερά και δεξιά) και ορθογώνιο άνοιγμα που το διαπερνά.',
  params: [
    { key: 'L', label: 'Μήκος βάσης', axis: 'X', defaultValue: 47 },
    { key: 'W', label: 'Βάθος', axis: 'Y', defaultValue: 24 },
    { key: 'Hb', label: 'Πάχος βάσης', axis: 'Z', defaultValue: 5 },
    { key: 'H', label: 'Ύψος πάνω από τη βάση', axis: 'Z', defaultValue: 20 },
    { key: 'La', label: 'Οριζόντια προεξοχή αριστερής κλίσης', axis: 'X', defaultValue: 10 },
    { key: 'Lt', label: 'Μήκος πάνω έδρας', axis: 'X', defaultValue: 20 },
    { key: 'th', label: 'Ύψος ανοίγματος', axis: 'Z', defaultValue: 10 },
    { key: 'tz', label: 'Άνοιγμα πάνω από τη βάση', axis: 'Z', defaultValue: 3 },
    { key: 'tw', label: 'Πλάτος ανοίγματος', axis: 'Y', defaultValue: 10 },
    { key: 'ty', label: 'Άνοιγμα από μπροστά', axis: 'Y', defaultValue: 7 },
  ],
  validate: ({ L, W, H, La, Lt, th, tz, tw, ty }) => {
    const out: Issue[] = [];
    if (La + Lt >= L)
      out.push(issue(['La', 'Lt', 'L'], `Η προεξοχή αριστερά (${f(La)}) και η πάνω έδρα (${f(Lt)}) πρέπει μαζί να είναι μικρότερες από το μήκος (${f(L)}).`));
    if (tz <= 0 || tz + th >= H)
      out.push(issue(['tz', 'th', 'H'], `Το άνοιγμα πρέπει να είναι μέσα στο ύψος: από ${f(tz)} έως ${f(tz + th)}, με ύψος πάνω από τη βάση ${f(H)}.`));
    if (ty <= 0 || ty + tw >= W)
      out.push(issue(['ty', 'tw', 'W'], `Το άνοιγμα πρέπει να είναι μέσα στο βάθος: από ${f(ty)} έως ${f(ty + tw)}, με βάθος ${f(W)}.`));
    return out;
  },
  build: ({ L, W, Hb, H, La, Lt, th, tz, tw, ty }) => {
    const Rr = L - La - Lt; // οριζόντια προεξοχή δεξιάς κλίσης
    const Ht = Hb + H;
    const z1 = Hb + tz; // κάτω και πάνω πλευρά του ανοίγματος
    const z2 = z1 + th;
    const y1 = ty;
    const y2 = ty + tw;
    const xl = (z: number) => (La * (z - Hb)) / H; // αριστερή κλίση στο ύψος z
    const xr = (z: number) => L - (Rr * (z - Hb)) / H; // δεξιά κλίση
    const [a1, b1, a2, b2] = [xl(z1), xr(z1), xl(z2), xr(z2)];

    // Τρεις ζώνες ύψους (κάτω: βάση + κομμάτι κλίσης, μέση: στο ύψος του ανοίγματος, πάνω) σε τρεις λωρίδες
    // βάθους· η μεσαία ζώνη λείπει από τη μεσαία λωρίδα (το άνοιγμα). Οι κοινές έδρες αφαιρούνται.
    const low: Pt2[] = [[0, 0], [L, 0], [L, Hb], [b1, z1], [a1, z1], [0, Hb]];
    const mid: Pt2[] = [[a1, z1], [b1, z1], [b2, z2], [a2, z2]];
    const top: Pt2[] = [[a2, z2], [b2, z2], [L - Rr, Ht], [La, Ht]];
    const slab = (p: Pt2[], ya: number, yb: number) => extrudeProfile({ outer: p, holes: [] }, yb - ya, (u, v, w) => [u, yb - w, v]).triangles;
    const pieces = [
      ...[[0, y1], [y1, y2], [y2, W]].flatMap(([ya, yb]) => [slab(low, ya, yb), slab(top, ya, yb)]),
      slab(mid, 0, y1),
      slab(mid, y2, W),
    ];
    const eps = 1e-6;
    const near = (v: number, t: number) => Math.abs(v - t) < eps;
    const inner = (t: Float32Array, i: number) => {
      const ys = [t[i + 1], t[i + 4], t[i + 7]];
      const zs = [t[i + 2], t[i + 5], t[i + 8]];
      const outsideOpening = (vals: number[], lo: number, hi: number) => vals.every((v) => v < lo + eps) || vals.every((v) => v > hi - eps);
      // κάθετα επίπεδα y1, y2 έξω από το ύψος του ανοίγματος
      for (const yp of [y1, y2]) if (ys.every((y) => near(y, yp)) && outsideOpening(zs, z1, z2)) return true;
      // οριζόντια επίπεδα z1, z2 έξω από το πλάτος του ανοίγματος
      for (const zp of [z1, z2]) if (zs.every((z) => near(z, zp)) && outsideOpening(ys, y1, y2)) return true;
      return false;
    };
    const tris: number[] = [];
    for (const p of pieces) for (let i = 0; i < p.length; i += 9) if (!inner(p, i)) tris.push(...p.subarray(i, i + 9));

    // Ακμές: το περίγραμμα μπροστά και πίσω, οι διαμήκεις ακμές του, τα δύο στόμια και οι ακμές του ανοίγματος.
    const edges: number[] = [];
    const line = (a: Vec3, b: Vec3) => edges.push(...a, ...b);
    const outline: Pt2[] = [[0, 0], [L, 0], [L, Hb], [L - Rr, Ht], [La, Ht], [0, Hb]];
    outline.forEach(([x, z], i) => {
      const [x2, z2] = outline[(i + 1) % outline.length];
      line([x, 0, z], [x2, 0, z2]);
      line([x, W, z], [x2, W, z2]);
      line([x, 0, z], [x, W, z]);
    });
    for (const [xa, xb] of [[a1, a2], [b1, b2]]) {
      line([xa, y1, z1], [xa, y2, z1]);
      line([xb, y1, z2], [xb, y2, z2]);
      line([xa, y1, z1], [xb, y1, z2]);
      line([xa, y2, z1], [xb, y2, z2]);
    }
    for (const y of [y1, y2]) {
      line([a1, y, z1], [b1, y, z1]);
      line([a2, y, z2], [b2, y, z2]);
    }

    return part(
      { triangles: new Float32Array(tris), edges: new Float32Array(edges), bbox: { min: [0, 0, 0], max: [L, W, Ht] } },
      {
        dims: [
          linear('L', L, [0, 0, 0], [L, 0, 0], [NZ, NY], true),
          linear('W', W, [0, 0, 0], [0, W, 0], [NZ, NX], true),
          linear('Hb', Hb, [0, 0, 0], [0, 0, Hb], [NX, NY]),
          linear('H', H, [0, 0, Hb], [0, 0, Ht], [NX, NY]),
          linear('La', La, [0, W, Ht], [La, W, Ht], [PZ, PY]),
          linear('Lt', Lt, [La, W, Ht], [La + Lt, W, Ht], [PZ, PY]),
          linear('tz', tz, [L, y2, Hb], [L, y2, z1], [PX, PY]),
          linear('th', th, [L, y2, z1], [L, y2, z2], [PX, PY]),
          linear('ty', ty, [L, 0, Hb], [L, y1, Hb], [PX, NZ]),
          linear('tw', tw, [L, y1, Hb], [L, y2, Hb], [PX, NZ]),
        ],
        circles: [],
        info: [
          { label: 'Οριζόντια προεξοχή δεξιάς κλίσης', value: Rr, unit: 'mm' },
          { label: 'Συνολικό ύψος', value: Ht, unit: 'mm' },
          { label: 'Μήκος ανοίγματος (κάτω)', value: b1 - a1, unit: 'mm' },
        ],
      },
    );
  },
};

// ---------------------------------------------------------------------------
// 6. 2ο εξάρτημα (βάση με δύο οπές, πίσω τοίχωμα με λοξές γωνίες, νεύρο στη μέση)
// ---------------------------------------------------------------------------
const bracket2: TemplateDef = {
  id: 'bracket-2',
  name: '2ο ΕΞΑΡΤΗΜΑ',
  defaultScale: { kind: 'enlarge', n: 2 },
  description: 'Βάση με δύο κατακόρυφες οπές, τοίχωμα πίσω με λοξές πάνω γωνίες και τριγωνικό νεύρο στη μέση.',
  params: [
    { key: 'L', label: 'Μήκος', axis: 'X', defaultValue: 70 },
    { key: 'W', label: 'Βάθος', axis: 'Y', defaultValue: 35 },
    { key: 'Hb', label: 'Πάχος βάσης', axis: 'Z', defaultValue: 10 },
    { key: 'Ht', label: 'Συνολικό ύψος', axis: 'Z', defaultValue: 35 },
    { key: 'He', label: 'Ύψος στις άκρες του τοιχώματος', axis: 'Z', defaultValue: 20 },
    { key: 'Lt', label: 'Μήκος πάνω πλευράς τοιχώματος', axis: 'X', defaultValue: 40 },
    { key: 'Wt', label: 'Πάχος τοιχώματος', axis: 'Y', defaultValue: 10 },
    { key: 'Rt', label: 'Πάχος νεύρου', axis: 'X', defaultValue: 10 },
    { key: 'Dh', label: 'Διάμετρος οπών Ø', defaultValue: 10 },
    { key: 'xh', label: 'Οπές από τις άκρες', axis: 'X', defaultValue: 15 },
    { key: 'yh', label: 'Οπές από μπροστά', axis: 'Y', defaultValue: 12.5 },
  ],
  validate: ({ L, W, Hb, Ht, He, Lt, Wt, Rt, Dh, xh, yh }) => {
    const out: Issue[] = [];
    if (He <= Hb || He >= Ht)
      out.push(issue(['He', 'Hb', 'Ht'], `Το ύψος στις άκρες (${f(He)}) πρέπει να είναι ανάμεσα στο πάχος της βάσης (${f(Hb)}) και το συνολικό ύψος (${f(Ht)}).`));
    if (Lt >= L)
      out.push(issue(['Lt', 'L'], `Η πάνω πλευρά (${f(Lt)}) πρέπει να είναι μικρότερη από το μήκος (${f(L)}).`));
    if (Wt >= W)
      out.push(issue(['Wt', 'W'], `Το τοίχωμα (${f(Wt)}) πρέπει να είναι λεπτότερο από το βάθος (${f(W)}).`));
    if (Rt > Lt)
      out.push(issue(['Rt', 'Lt'], `Το νεύρο (${f(Rt)}) δεν μπορεί να είναι φαρδύτερο από την πάνω πλευρά (${f(Lt)}).`));
    if (xh - Dh / 2 <= 0 || xh + Dh / 2 >= (L - Rt) / 2)
      out.push(issue(['xh', 'Dh'], `Οι οπές πρέπει να είναι ανάμεσα στην άκρη και το νεύρο: από ${f(Dh / 2)} έως ${f((L - Rt) / 2 - Dh / 2)} από την άκρη.`));
    if (yh - Dh / 2 <= 0 || yh + Dh / 2 >= W - Wt)
      out.push(issue(['yh', 'Dh'], `Οι οπές πρέπει να είναι μπροστά από το τοίχωμα: από ${f(Dh / 2)} έως ${f(W - Wt - Dh / 2)} από μπροστά.`));
    return out;
  },
  build: ({ L, W, Hb, Ht, He, Lt, Wt, Rt, Dh, xh, yh }) => {
    const yw = W - Wt; // μπροστινή έδρα τοιχώματος
    const cx = (L - Lt) / 2; // οριζόντιο μήκος κάθε λοξής γωνίας
    const r0 = (L - Rt) / 2;
    const r1 = (L + Rt) / 2;
    const holes = [xh, L - xh].map((x) => circlePolygon(x, yh, Dh / 2, HOLE));

    // Στερεά που ακουμπούν: μπροστινή βάση με οπές, πίσω βάση κάτω από το τοίχωμα, τοίχωμα (προφίλ x-z κατά Y),
    // νεύρο (προφίλ y-z κατά X). Οι κοινές έδρες μπροστινής/πίσω βάσης και πίσω βάσης/τοιχώματος αφαιρούνται.
    const front = extrudeProfile({ outer: [[0, 0], [L, 0], [L, yw], [0, yw]], holes }, Hb, (u, v, w) => [u, v, w]);
    const back = boxUnion([{ min: [0, yw, 0], max: [L, W, Hb] }]);
    const wallProfile: Pt2[] = [[0, Hb], [L, Hb], [L, He], [L - cx, Ht], [cx, Ht], [0, He]];
    const wall = extrudeProfile({ outer: wallProfile, holes: [] }, Wt, (u, v, w) => [u, W - w, v]);
    const rib = extrudeProfile({ outer: [[0, Hb], [yw, Hb], [yw, Ht]], holes: [] }, Rt, (u, v, w) => [r0 + w, u, v]);
    const eps = 1e-6;
    const inner = (t: Float32Array, i: number) => {
      const ys = [t[i + 1], t[i + 4], t[i + 7]];
      const zs = [t[i + 2], t[i + 5], t[i + 8]];
      const atYw = ys.every((y) => Math.abs(y - yw) < eps) && zs.every((z) => z < Hb + eps);
      const atHb = zs.every((z) => Math.abs(z - Hb) < eps) && ys.every((y) => y > yw - eps);
      return atYw || atHb;
    };
    const tris: number[] = [];
    for (const p of [front.triangles, back.triangles, wall.triangles])
      for (let i = 0; i < p.length; i += 9) if (!inner(p, i)) tris.push(...p.subarray(i, i + 9));
    const triangles = new Float32Array([...tris, ...rib.triangles]);

    // Ακμές: μόνο οι πραγματικές (το τοίχωμα είναι στο ίδιο επίπεδο με την αριστερή, δεξιά και πίσω έδρα της βάσης).
    const edges: number[] = [];
    const line = (a: Vec3, b: Vec3) => edges.push(...a, ...b);
    // βάση: κάτω περίγραμμα, πάνω ακμές μπροστά από το τοίχωμα, κατακόρυφες γωνίες
    line([0, 0, 0], [L, 0, 0]);
    line([L, 0, 0], [L, W, 0]);
    line([L, W, 0], [0, W, 0]);
    line([0, W, 0], [0, 0, 0]);
    line([0, 0, Hb], [L, 0, Hb]);
    line([0, 0, Hb], [0, yw, Hb]);
    line([L, 0, Hb], [L, yw, Hb]);
    line([0, 0, 0], [0, 0, Hb]);
    line([L, 0, 0], [L, 0, Hb]);
    line([0, W, 0], [0, W, He]);
    line([L, W, 0], [L, W, He]);
    for (const h of holes)
      for (const z of [0, Hb])
        h.forEach(([x, y], i) => {
          const [x2, y2] = h[(i + 1) % h.length];
          line([x, y, z], [x2, y2, z]);
        });
    // τοίχωμα: μπροστινό και πίσω περίγραμμα (χωρίς τις ακμές που χάνονται σε κοινά επίπεδα), διαμήκεις ακμές
    const wallTop: Pt2[] = [[0, He], [cx, Ht], [L - cx, Ht], [L, He]];
    wallTop.forEach(([x, z], i) => {
      if (i < wallTop.length - 1) {
        const [x2, z2] = wallTop[i + 1];
        line([x, yw, z], [x2, yw, z2]);
        line([x, W, z], [x2, W, z2]);
      }
      line([x, yw, z], [x, W, z]);
    });
    line([0, yw, Hb], [0, yw, He]);
    line([L, yw, Hb], [L, yw, He]);
    line([0, yw, Hb], [r0, yw, Hb]);
    line([r1, yw, Hb], [L, yw, Hb]);
    // νεύρο: οι δύο τριγωνικές έδρες
    for (const x of [r0, r1]) {
      line([x, 0, Hb], [x, yw, Ht]);
      line([x, yw, Hb], [x, yw, Ht]);
      line([x, 0, Hb], [x, yw, Hb]);
    }

    return part(
      { triangles, edges: new Float32Array(edges), bbox: { min: [0, 0, 0], max: [L, W, Ht] } },
      {
        dims: [
          linear('L', L, [0, 0, 0], [L, 0, 0], [NZ, NY], true),
          linear('W', W, [L, 0, 0], [L, W, 0], [NZ, PX], true),
          linear('Hb', Hb, [0, 0, 0], [0, 0, Hb], [NX, NY]),
          linear('Ht', Ht, [L, W, 0], [L, W, Ht], [PX, PY], true),
          linear('He', He, [L, W, 0], [L, W, He], [PX, PY]),
          linear('Lt', Lt, [cx, W, Ht], [L - cx, W, Ht], [PZ, PY]),
          linear('Rt', Rt, [r0, yw, Ht], [r1, yw, Ht], [PZ, NY]),
          linear('Wt', Wt, [L, yw, Hb], [L, W, Hb], [PX, NZ]),
          { kind: 'diameter', id: 'Dh', value: Dh, center: [L - xh, yh, Hb], axis: PZ, overall: false },
          linear('xh', xh, [L - xh, yh, Hb], [L, yh, Hb], [PZ, NY]),
          linear('yh', yh, [L - xh, 0, Hb], [L - xh, yh, Hb], [PZ, PX]),
        ],
        circles: [xh, L - xh].map((x) => ({ center: [x, yh, 0] as Vec3, axis: PZ, radius: Dh / 2, length: Hb })),
        info: [
          { label: 'Λοξή γωνία (οριζόντια × κατακόρυφα)', value: cx, unit: 'mm' },
          { label: 'Ύψος τοιχώματος πάνω από τη βάση', value: Ht - Hb, unit: 'mm' },
          { label: 'Βάθος μπροστά από το τοίχωμα', value: yw, unit: 'mm' },
        ],
      },
    );
  },
};

// ---------------------------------------------------------------------------
// 7. Γραμμικός οδηγός (σώμα με εγκοπή Τ από κάτω, δύο ορθοστάτες πάνω με εγκάρσια εγκοπή)
// ---------------------------------------------------------------------------
const linearGuide: TemplateDef = {
  id: 'linear-guide',
  name: 'ΓΡΑΜΜΙΚΟΣ ΟΔΗΓΟΣ',
  description: 'Σώμα με εγκοπή σχήματος Τ από κάτω, δύο ορθοστάτες από πάνω και εγκάρσια εγκοπή στην κορυφή τους.',
  params: [
    { key: 'L', label: 'Μήκος (πρόσοψη)', axis: 'X', defaultValue: 50 },
    { key: 'W', label: 'Βάθος', axis: 'Y', defaultValue: 50 },
    { key: 'H', label: 'Συνολικό ύψος', axis: 'Z', defaultValue: 50 },
    { key: 'Hb', label: 'Ύψος σώματος', axis: 'Z', defaultValue: 30 },
    { key: 'Wo', label: 'Ορθοστάτες: εξωτερικό πλάτος', axis: 'X', defaultValue: 40 },
    { key: 'Wi', label: 'Ορθοστάτες: άνοιγμα ανάμεσα', axis: 'X', defaultValue: 20 },
    { key: 'Ts', label: 'Εγκοπή Τ: πλάτος πάνω', axis: 'X', defaultValue: 30 },
    { key: 'Tn', label: 'Εγκοπή Τ: πλάτος λαιμού', axis: 'X', defaultValue: 15 },
    { key: 'Th', label: 'Εγκοπή Τ: συνολικό ύψος', axis: 'Z', defaultValue: 20 },
    { key: 'Tw', label: 'Εγκοπή Τ: ύψος πάνω μέρους', axis: 'Z', defaultValue: 10 },
    { key: 'Cd', label: 'Εγκάρσια εγκοπή: βάθος', axis: 'Z', defaultValue: 10 },
    { key: 'Cs', label: 'Εγκάρσια εγκοπή: πλάτος', axis: 'Y', defaultValue: 10 },
    { key: 'Cb', label: 'Εγκάρσια εγκοπή: από πίσω', axis: 'Y', defaultValue: 20 },
  ],
  validate: ({ L, W, H, Hb, Wo, Wi, Ts, Tn, Th, Tw, Cd, Cs, Cb }) => {
    const out: Issue[] = [];
    if (Hb >= H) out.push(issue(['Hb', 'H'], `Το σώμα (${f(Hb)}) πρέπει να είναι χαμηλότερο από το συνολικό ύψος (${f(H)}).`));
    if (Wi >= Wo || Wo >= L)
      out.push(issue(['Wo', 'Wi', 'L'], `Πρέπει: άνοιγμα (${f(Wi)}) < εξωτερικό πλάτος ορθοστατών (${f(Wo)}) < μήκος (${f(L)}).`));
    if (Tn >= Ts || Ts >= L)
      out.push(issue(['Ts', 'Tn', 'L'], `Πρέπει: λαιμός (${f(Tn)}) < πλάτος εγκοπής (${f(Ts)}) < μήκος (${f(L)}).`));
    if (Tw >= Th || Th >= Hb)
      out.push(issue(['Th', 'Tw', 'Hb'], `Πρέπει: πάνω μέρος εγκοπής (${f(Tw)}) < ύψος εγκοπής (${f(Th)}) < ύψος σώματος (${f(Hb)}).`));
    if (Cd >= H - Hb)
      out.push(issue(['Cd', 'H', 'Hb'], `Η εγκάρσια εγκοπή (${f(Cd)}) πρέπει να είναι ρηχότερη από τους ορθοστάτες (${f(H - Hb)}).`));
    if (Cb + Cs >= W)
      out.push(issue(['Cb', 'Cs', 'W'], `Η εγκάρσια εγκοπή πρέπει να είναι μέσα στο βάθος: από πίσω ${f(Cb)} + πλάτος ${f(Cs)} < ${f(W)}.`));
    return out;
  },
  build: ({ L, W, H, Hb, Wo, Wi, Ts, Tn, Th, Tw, Cd, Cs, Cb }) => {
    const c = L / 2;
    const [o0, o1, i0, i1] = [c - Wo / 2, c + Wo / 2, c - Wi / 2, c + Wi / 2]; // ορθοστάτες: o0..i0 και i1..o1
    const [s0, s1, n0, n1] = [c - Ts / 2, c + Ts / 2, c - Tn / 2, c + Tn / 2];
    const zc = H - Cd; // πάτος της εγκάρσιας εγκοπής
    const ya = W - Cb - Cs; // η εγκάρσια εγκοπή: ya..yb
    const yb = W - Cb;
    const profile = (top: number): Pt2[] => [
      [0, 0], [n0, 0], [n0, Th - Tw], [s0, Th - Tw], [s0, Th], [s1, Th], [s1, Th - Tw], [n1, Th - Tw], [n1, 0], [L, 0],
      [L, Hb], [o1, Hb], [o1, top], [i1, top], [i1, Hb], [i0, Hb], [i0, top], [o0, top], [o0, Hb], [0, Hb],
    ];

    // Το προφίλ ως το πάτο της εγκάρσιας εγκοπής σε τρεις λωρίδες βάθους, και οι κορυφές των ορθοστατών μπροστά
    // και πίσω από την εγκοπή. Οι κοινές έδρες αφαιρούνται, ώστε να μένει μία κλειστή επιφάνεια.
    const low = profile(zc);
    const slab = (ys: number, ye: number) => extrudeProfile({ outer: low, holes: [] }, ye - ys, (u, v, w) => [u, ye - w, v]).triangles;
    const tops = [[0, ya], [yb, W]].flatMap(([ys, ye]) =>
      [[o0, i0], [i1, o1]].map(([x0, x1]) => boxUnion([{ min: [x0, ys, zc], max: [x1, ye, H] }]).triangles),
    );
    const eps = 1e-6;
    const inner = (t: Float32Array, i: number) => {
      const ys = [t[i + 1], t[i + 4], t[i + 7]];
      const zs = [t[i + 2], t[i + 5], t[i + 8]];
      for (const yp of [ya, yb]) if (ys.every((y) => Math.abs(y - yp) < eps) && zs.every((z) => z < zc + eps)) return true;
      return zs.every((z) => Math.abs(z - zc) < eps) && (ys.every((y) => y < ya + eps) || ys.every((y) => y > yb - eps));
    };
    const tris: number[] = [];
    for (const p of [slab(0, ya), slab(ya, yb), slab(yb, W), ...tops])
      for (let i = 0; i < p.length; i += 9) if (!inner(p, i)) tris.push(...p.subarray(i, i + 9));

    // Ακμές: πρόσοψη και πίσω όψη, διαμήκεις ακμές (στις κορυφές των ορθοστατών διακόπτονται από την εγκοπή).
    const edges: number[] = [];
    const line = (a: Vec3, b: Vec3) => edges.push(...a, ...b);
    const full = profile(H);
    full.forEach(([x, z], i) => {
      const [x2, z2] = full[(i + 1) % full.length];
      line([x, 0, z], [x2, 0, z2]);
      line([x, W, z], [x2, W, z2]);
      if (Math.abs(z - H) < eps) {
        line([x, 0, z], [x, ya, z]);
        line([x, yb, z], [x, W, z]);
      } else line([x, 0, z], [x, W, z]);
    });
    for (const [x0, x1] of [[o0, i0], [i1, o1]]) {
      for (const y of [ya, yb]) {
        line([x0, y, zc], [x1, y, zc]);
        line([x0, y, zc], [x0, y, H]);
        line([x1, y, zc], [x1, y, H]);
        line([x0, y, H], [x1, y, H]);
      }
      line([x0, ya, zc], [x0, yb, zc]);
      line([x1, ya, zc], [x1, yb, zc]);
    }

    return part(
      { triangles: new Float32Array(tris), edges: new Float32Array(edges), bbox: { min: [0, 0, 0], max: [L, W, H] } },
      {
        dims: [
          linear('L', L, [0, 0, 0], [L, 0, 0], [NZ, NY], true),
          linear('W', W, [L, 0, 0], [L, W, 0], [NZ, PX], true),
          linear('H', H, [o1, W, 0], [o1, W, H], [PX, PY], true),
          linear('Hb', Hb, [L, W, 0], [L, W, Hb], [PX, PY]),
          linear('Wo', Wo, [o0, 0, Hb], [o1, 0, Hb], [PZ, NY]),
          linear('Wi', Wi, [i0, 0, Hb], [i1, 0, Hb], [PZ, NY]),
          linear('Ts', Ts, [s0, 0, Th - Tw], [s1, 0, Th - Tw], [NZ, NY]),
          linear('Tn', Tn, [n0, 0, 0], [n1, 0, 0], [NZ, NY]),
          linear('Th', Th, [0, 0, 0], [0, 0, Th], [NX, NY]),
          linear('Tw', Tw, [0, 0, Th - Tw], [0, 0, Th], [NX, NY]),
          linear('Cd', Cd, [i0, yb, zc], [i0, yb, H], [PX, PY]),
          linear('Cb', Cb, [o0, yb, H], [o0, W, H], [PZ, NX]),
        ],
        circles: [],
        info: [
          { label: 'Πλάτος κάθε ορθοστάτη', value: (Wo - Wi) / 2, unit: 'mm' },
          { label: 'Ύψος ορθοστατών', value: H - Hb, unit: 'mm' },
          { label: 'Υλικό πάνω από την εγκοπή Τ', value: Hb - Th, unit: 'mm' },
        ],
      },
    );
  },
};

export const TEMPLATES: TemplateDef[] = [notchedCube, steppedBlock, bearingBlock, cradleBlock, bunker, bracket2, linearGuide];

export const templateById = (id: string): TemplateDef =>
  TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
