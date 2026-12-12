export function validIdentity(value: string, allowDemo = false) {
  if (!/^[0-9]{10}$/.test(value)) return false;
  const province = Number(value.slice(0, 2));
  if (!(province >= 1 && province <= 24) && !(allowDemo && province === 0) && province !== 30) return false;
  if (Number(value[2]) > 5) return false;
  const total = [...value.slice(0, 9)].reduce((sum, digit, index) => {
    const weighted = Number(digit) * (index % 2 === 0 ? 2 : 1);
    return sum + (weighted > 9 ? weighted - 9 : weighted);
  }, 0);
  return (10 - total % 10) % 10 === Number(value[9]);
}
