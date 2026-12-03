// Message mentions are stored as @[display name](user_id) in the existing TEXT column.
// The browser displays only @display name. Resolve IDs against active project membership.
export const mentionPattern = () => /@\[([^\]\r\n]{1,180})\]\(([1-9]\d{0,19})\)/g;
export const mentionName = value => String(value||'Researcher').replace(/[\[\]\r\n]/g,' ').trim().slice(0,180)||'Researcher';
export function resolveMentions(content, members, senderId) {
  const allowed = new Map(members.map(m=>[String(m.user_id),m]));
  const recipients = new Set();
  const normalized = content.replace(mentionPattern(), (token,label,id)=>{
    const member=allowed.get(id);
    if (!member || String(senderId)===id) return '@'+label;
    recipients.add(id);
    return `@[${mentionName(member.full_name)}](${id})`;
  });
  return {content:normalized,recipients:[...recipients]};
}
