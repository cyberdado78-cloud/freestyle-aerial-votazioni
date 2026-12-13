(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ScoreFlowFacReference = api;
})(globalThis, function () {
  'use strict';
  const rome = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' });
  const copy = {
    it: { title: 'Scuola o coach di riferimento', hint: 'Per ogni minorenne indica una scuola oppure un coach, anche nel Duo. Il telefono del coach è facoltativo.', missing: 'Indica una scuola oppure un coach di riferimento.', date: 'Inserisci una data di nascita valida.' },
    en: { title: 'School or coach', hint: 'For each minor, provide either a school or a coach, including in Duo entries. The coach’s phone number is optional.', missing: 'Provide either a school or a coach.', date: 'Enter a valid date of birth.' },
    fr: { title: 'École ou entraîneur référent', hint: 'Pour chaque mineur, indiquez une école ou un entraîneur, y compris en duo. Le téléphone de l’entraîneur est facultatif.', missing: 'Indiquez une école ou un entraîneur référent.', date: 'Indiquez une date de naissance valide.' },
    es: { title: 'Escuela o entrenador de referencia', hint: 'Por cada menor, indica una escuela o un entrenador, también en dúo. El teléfono del entrenador es opcional.', missing: 'Indica una escuela o un entrenador de referencia.', date: 'Introduce una fecha de nacimiento válida.' }
  };
  const filled = value => typeof value === 'string' && Boolean(value.trim());
  function ageAt(birthDate, asOf = Date.now()) {
    if (typeof birthDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || birthDate < '0001-01-01') return null;
    const birth = new Date(`${birthDate}T00:00:00Z`);
    const today = new Date(asOf);
    if (!Number.isFinite(+birth) || birth.toISOString().slice(0, 10) !== birthDate || !Number.isFinite(+today)) return null;
    const day = rome.format(today);
    if (birthDate > day) return null;
    return Number(day.slice(0, 4)) - Number(birthDate.slice(0, 4)) - Number(day.slice(5) < birthDate.slice(5));
  }
  function issue(profile, asOf = Date.now()) {
    const age = ageAt(profile.birthDate, asOf);
    if (age === null) return 'date';
    return age < 18 && !filled(profile.schoolName) && !filled(profile.coachName) ? 'missing' : '';
  }
  return { ageAt, issue, copyFor: language => copy[language] || copy.it };
});
