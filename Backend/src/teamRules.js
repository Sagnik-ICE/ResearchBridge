export const validTeamCode=v=>typeof v==='string' && /^\d{4,16}$/.test(v);
export const validTeamPassword=v=>typeof v==='string' && v.length>=6 && v.length<=128 && /[A-Za-z]/.test(v) && /\d/.test(v) && /[^A-Za-z0-9\s]/.test(v);
