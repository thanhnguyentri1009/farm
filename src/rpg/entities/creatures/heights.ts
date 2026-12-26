/* Đỉnh đầu quái cao bao nhiêu mét khi size = 1 (kể cả độ bay): chỗ đặt thanh máu. Loài không ghi thì 1.2. */
const HEAD: Record<string, number> = {
  slime: 0.85, 'slime-king': 1, 'horn-rabbit': 1.25, 'field-wolf': 1.05, 'goblin-scout': 1.5, 'goblin-warrior': 1.5, 'goblin-chief': 1.65,
  'forest-spider': 1.3, 'cave-bat': 1.5, 'bone-miner': 1.75, stoneman: 1.4, golem: 1.4, 'poison-frog': 0.95, phantom: 1.95, 'hollow-knight': 1.8,
  'swamp-witch': 1.2, 'fire-salamander': 0.85, 'horned-demon': 1.9, 'lava-warden': 1.55, 'abyss-dragon': 1.5,
  'moss-bat': 1.4, 'fang-squirrel': 1.2, 'bark-boar': 1.05, 'rotten-treant': 2,
  'den-scout': 1.45, 'goblin-slinger': 1.45, 'den-warrior': 1.4, 'goblin-shield': 1.4, 'goblin-shaman': 1.45, 'hook-butcher': 1.5,
}
export const headHeight = (id: string) => HEAD[id] ?? 1.2
