(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ScoreFlowFacReference = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const dateFormatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit'
  });
  const clean = value => String(value ?? '').trim();
  const copy = {
    it: { video: 'Massimo 50 MB · durata indicativa: circa 1:30. Se il file supera 50 MB, esportalo a qualità più bassa.', title: 'Scuola o coach di riferimento', hint: 'Per gli atleti minorenni è obbligatorio indicare almeno una scuola o un coach di riferimento.', date: 'Inserisci una data di nascita valida.', missing: 'Indica almeno una scuola o un coach di riferimento.' },
    en: { video: '50 MB maximum · suggested length: around 1:30. If the file exceeds 50 MB, export it at a lower quality.', title: 'School or coach', hint: 'Athletes under 18 must provide at least one school or coach.', date: 'Enter a valid date of birth.', missing: 'Provide at least one school or coach.' },
    fr: { video: '50 Mo maximum · durée indicative : environ 1 min 30. Si le fichier dépasse 50 Mo, exportez-le dans une qualité inférieure.', title: 'École ou entraîneur référent', hint: 'Les athlètes mineurs doivent indiquer au moins une école ou un entraîneur référent.', date: 'Indiquez une date de naissance valide.', missing: 'Indiquez au moins une école ou un entraîneur référent.' },
    es: { video: '50 MB como máximo · duración orientativa: alrededor de 1:30. Si el archivo supera 50 MB, expórtalo con menor calidad.', title: 'Escuela o entrenador de referencia', hint: 'Los deportistas menores de edad deben indicar al menos una escuela o un entrenador de referencia.', date: 'Introduce una fecha de nacimiento válida.', missing: 'Indica al menos una escuela o un entrenador de referencia.' }
  };
  function localDate(value) {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? dateFormatter.format(date) : '';
  }
  function ageAt(birthDate, registeredAt = Date.now()) {
    const raw = clean(birthDate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || raw < '0001-01-01') return null;
    const birth = new Date(raw + 'T00:00:00Z');
    if (!Number.isFinite(birth.getTime()) || birth.toISOString().slice(0, 10) !== raw) return null;
    const registrationDay = localDate(registeredAt);
    if (!registrationDay || raw > registrationDay) return null;
    return Number(registrationDay.slice(0, 4)) - Number(raw.slice(0, 4))
      - Number(registrationDay.slice(5) < raw.slice(5));
  }
  function issue(profile, { fac2027, registeredAt = Date.now() } = {}) {
    const age = fac2027 ? ageAt(profile.birthDate, registeredAt) : null;
    if (fac2027 && age == null) return 'date';
    const school = clean(profile.schoolName), coach = clean(profile.coachName), phone = clean(profile.coachPhone);
    if (fac2027 && age < 18) return school || coach ? '' : 'missing';
    return school && coach && phone ? '' : 'adult';
  }
  return { ageAt, issue, copyFor: language => copy[language] || copy.it };
});
