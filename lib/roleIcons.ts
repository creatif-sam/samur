// The icons to choose from for a role or a category, by area of life. All of them are old
// enough (before Emoji 12) to show on older phones; newer ones would appear as empty boxes there.
export const ICON_GROUPS: { label: string; icons: string[] }[] = [
  { label: 'Faith and prayer', icons: ['🙏', '✝️', '⛪', '📖', '🕊️', '🕯️', '🔥', '👼', '🍞', '🍷', '🎺', '🔔', '👑', '⚓', '🛡️', '⚔️', '🗝️', '🌅', '📿', '🎶', '🐑', '🌿', '💒', '🙇'] },
  { label: 'Family', icons: ['💍', '👨‍👩‍👧', '👨‍👩‍👧‍👦', '👪', '👩‍👧', '👨‍👦', '👶', '🤰', '🤱', '👦', '👧', '👨', '👩', '👴', '👵', '👫', '💑', '🏠', '🏡', '🍼', '🧸', '❤️', '💞', '🐶'] },
  { label: 'Friends and community', icons: ['🤝', '👥', '👋', '🙌', '🤗', '💬', '📞', '💌', '🎁', '🎉', '🥂', '☕', '🍽️', '🤲', '👂', '🌍', '🏘️', '🗣️', '✊', '🤜', '💐', '🎂', '🎈', '🕺'] },
  { label: 'Work and money', icons: ['💼', '👔', '💻', '📈', '📊', '💰', '🏦', '🚀', '💡', '🏢', '🏭', '🛠️', '⚙️', '👷', '👩‍⚕️', '👨‍⚕️', '👩‍🍳', '👨‍🍳', '👩‍💻', '👨‍💻', '⚖️', '📣', '🛒', '🚚'] },
  { label: 'Study and teaching', icons: ['🎓', '📚', '✏️', '📝', '🧑‍🏫', '👩‍🏫', '👨‍🏫', '👩‍🎓', '👨‍🎓', '🏫', '🧠', '🔬', '🔭', '🧪', '🧮', '🌐', '🖋️', '📓', '📰', '🔎', '🧩', '📌', '🎒', '🏅'] },
  { label: 'Health and sport', icons: ['🏃', '🚶', '💪', '🏋️', '🚴', '🏊', '🧘', '🤸', '🧗', '🥾', '⚽', '🏀', '🎾', '🏐', '🥊', '🏆', '🥇', '⏱️', '🥗', '🍎', '💧', '😴', '💊', '🏥'] },
  { label: 'Home and nature', icons: ['🧹', '🧺', '🍳', '🛋️', '🛏️', '🔧', '🔨', '🔑', '🚗', '🏍️', '🌱', '🌳', '🌻', '🌾', '🐄', '🐓', '🐱', '🐾', '🐝', '🦋', '☀️', '🌙', '🌊', '🏞️'] },
  { label: 'Arts and leisure', icons: ['🎨', '🎵', '🎸', '🎹', '🎤', '🥁', '🎻', '🎷', '🎭', '🎬', '📷', '🎥', '🎙️', '✍️', '🎮', '🎲', '🧵', '🧶', '✂️', '💃', '🏖️', '🏕️', '🎣', '✈️'] },
  { label: 'Symbols', icons: ['⭐', '🌟', '✨', '🎯', '🧭', '🏔️', '💎', '🏁', '🚩', '⚡', '🌈', '⏳', '♾️', '✅', '🔒', '🗺️', '💜', '💙', '💚', '💛', '🧡', '🖤', '🦁', '🦅'] },
]

export const DEFAULT_ICON = '⭐'

// The same icon can be stored with or without its invisible "show in colour" mark
const bare = (icon: string) => icon.replace(/️/g, '')
export const sameIcon = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && bare(a) === bare(b)

// The group holding an icon, so the picker opens where your current one is (the first group otherwise)
export function iconGroupIndex(icon: string | null | undefined) {
  return Math.max(0, ICON_GROUPS.findIndex(g => g.icons.some(i => sameIcon(i, icon))))
}
