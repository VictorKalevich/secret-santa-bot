// Texts of src/contest.js (067): party game - refusals, role message, log details
export default {
  'contest.none': '还没有游戏，请在“管理”中创建。',
  'contest.exists': '游戏已经创建了。',
  'contest.changed': '游戏刚刚被修改过。请检查角色后再试一次。',
  'contest.tooMany': '角色太多：最多 {max} 个。',
  'contest.itemLong': '第 {n} 个角色超过了 {max} 个字符。',
  'contest.noPlayers': '没有人可以分配角色：活动中没有参与者，或者所有人都被标记为“不参与”。',
  'contest.fewItems': '角色：{items} 个，参与游戏：{players} 人。角色数量不能少于参与游戏的人数。',
  'contest.noRole': '这位参与者在游戏中没有角色。',
  'contest.stale': '角色已重新分配，请刷新页面。',
  // Message to whoever got a role - without the role text
  'contest.drawn': '🎭 <b>聚会游戏 · {title}</b>\n\n你分到了一个角色！在应用的“信息”页面查看。',
  'contest.redrawn': '🎭 <b>聚会游戏 · {title}</b>\n\n角色已重新分配，你有了新角色。在应用的“信息”页面查看。',
  'contest.button': '🎭 我的角色',
  // Log details - without role texts or the note
  'contest.audit.items': '角色：{n}',
  'contest.audit.skips': '不参与：{n}',
  'contest.audit.drawn': '已分配角色：{n}',
};
