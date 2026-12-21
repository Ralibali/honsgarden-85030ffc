export function publicEggSaleTitle(name, location = '') {
  const place = location ? ` i ${location}` : '';
  const title = `${name} – Köp färska ägg${place}`;
  const display = title.length > 50 ? `${name}${place}` : title;
  return `${display} | Hönsgården`;
}

export function publicEggSaleDescription(text, location = '') {
  const hasLocation = !location || text.toLocaleLowerCase('sv').includes(location.toLocaleLowerCase('sv'));
  const description = hasLocation ? text : `Hämta ägg i ${location}. ${text}`;
  if (description.length <= 158) return description;
  return description.slice(0, 157).replace(/\s+\S*$/, '') + '…';
}
