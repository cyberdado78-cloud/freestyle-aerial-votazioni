(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ScoreFlowStartOrder = api;
})(globalThis, function () {
  'use strict';
  const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();
  const levelKey = value => clean(value).toLocaleLowerCase('it');
  const explicitLevel = /(?:^|\s|-)(base|intermedio|avanzato)$/i;
  const keyOf = (discipline, categoryId, level) => JSON.stringify([discipline, categoryId, levelKey(level)]);
  const isLocked = event => Boolean(event.scores?.length || event.publicVotes?.length || event.scoreHistory?.length
    || event.control?.voteStartedAt || !['', 'setup', 'registered', 'ready'].includes(event.control?.status || '')
    || event.participants?.some(item => ['competing', 'completed', 'repeat'].includes(item.status)));

  function groups(event) {
    const categories = new Map((event.categories || []).map(category => [category.id, category]));
    const disciplines = new Set((event.disciplines || []).map(clean).filter(Boolean));
    for (const category of categories.values()) if (clean(category.discipline)) disciplines.add(clean(category.discipline));
    for (const item of event.participants || []) disciplines.add(clean(item.discipline));
    if (!disciplines.size) disciplines.add('');
    const sections = new Map([...disciplines].map(discipline => [discipline, new Map()]));
    const add = (discipline, categoryId, category, level = '') => {
      const name = clean(category?.name) || 'Senza categoria';
      const label = explicitLevel.test(name) ? '' : clean(level);
      const key = keyOf(discipline, categoryId, label);
      const blocks = sections.get(discipline);
      if (!blocks.has(key)) blocks.set(key, { key, name, level: label, participants: [] });
      return blocks.get(key);
    };
    for (const discipline of disciplines) {
      for (const [id, category] of categories) {
        if (clean(category.discipline) && clean(category.discipline) !== discipline) continue;
        const preset = Array.isArray(category.levels) ? category.levels : category.level ? [category.level] : [];
        const present = (event.participants || []).filter(item => item.categoryId === id && clean(item.discipline) === discipline);
        const levels = [...preset, ...present.map(item => item.level)];
        for (const level of levels.length ? levels : ['']) add(discipline, id, category, level);
      }
    }
    for (const item of event.participants || []) add(clean(item.discipline), item.categoryId || '', categories.get(item.categoryId), item.level).participants.push(item);
    const order = new Map((Array.isArray(event.startOrder) ? event.startOrder : []).map((key, index) => [key, index]));
    const rank = key => order.get(key) ?? Infinity;
    return [...sections].map(([discipline, blocks]) => ({ discipline, blocks: [...blocks.values()]
      .sort((a, b) => rank(a.key) - rank(b.key)) }));
  }

  function apply(event) {
    if (isLocked(event) || !event.startOrder?.length) return false;
    event.participants = groups(event).flatMap(section => section.blocks.flatMap(block => block.participants));
    event.participants.forEach((item, index) => { item.order = index + 1; });
    if (event.control) event.control.currentParticipantId = event.participants.find(item =>
      (item.round || 'qualification') === (event.control.round || 'qualification') && item.status !== 'dns')?.id || null;
    return true;
  }

  function arrange(event, key, step = 0) {
    if (isLocked(event)) return false;
    const schedule = groups(event);
    if (step) {
      const section = schedule.find(item => item.blocks.some(block => block.key === key));
      const index = section?.blocks.findIndex(block => block.key === key) ?? -1;
      const next = index + step;
      if (![-1, 1].includes(step) || index < 0 || !section?.blocks[next]) return false;
      [section.blocks[index], section.blocks[next]] = [section.blocks[next], section.blocks[index]];
    }
    event.startOrder = schedule.flatMap(section => section.blocks.map(block => block.key));
    return apply(event);
  }

  function archivedRegistration(entry, synced, approvedDuoCodes) {
    return Boolean(synced || ['withdrawn', 'duplicate'].includes(entry.profile?.review?.status)
      || (entry.profile?.duoRole === 'partner' && approvedDuoCodes.has(entry.profile.duoCode)));
  }

  return { groups, isLocked, apply, arrange, archivedRegistration };
});
