import { appLocale, trNow } from '@/lib/i18n'

// Ready-made outlines, offered while a note is still blank

export type NoteTemplate = { id: string; name: string; sections: { heading: string; list?: 'bullets' | 'checklist' }[] }

export const NOTE_TEMPLATES: NoteTemplate[] = [
  { id: 'sermon', name: 'Sermon notes', sections: [
    { heading: 'Scripture' }, { heading: 'Key points', list: 'bullets' }, { heading: 'What God is saying to me' }, { heading: 'What I will do', list: 'checklist' },
  ] },
  { id: 'meeting', name: 'Meeting', sections: [
    { heading: 'Who was there' }, { heading: 'What we discussed', list: 'bullets' }, { heading: 'What we decided', list: 'bullets' }, { heading: 'Next steps', list: 'checklist' },
  ] },
  { id: 'reflection', name: 'Weekly reflection', sections: [
    { heading: 'What went well' }, { heading: 'What was hard' }, { heading: 'What I learned' }, { heading: 'Next week I will', list: 'checklist' },
  ] },
]

const BODY = {
  none: '<p></p>',
  bullets: '<ul><li><p></p></li></ul>',
  checklist: '<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p></p></div></li></ul>',
}

export function templateNote(t: NoteTemplate, now = new Date()) {
  return {
    title: `${trNow(t.name)} · ${now.toLocaleDateString(appLocale(), { day: 'numeric', month: 'short' })}`,
    content: t.sections.map(s => `<h2>${trNow(s.heading)}</h2>${BODY[s.list ?? 'none']}`).join(''),
  }
}
