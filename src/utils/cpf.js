export const somenteDigitos = (valor) => String(valor ?? '').replace(/\D/g, '');

export function digitosVerificadores(base9) {
  const digito = (numeros) => {
    const soma = [...numeros].reduce((total, n, i) => total + Number(n) * (numeros.length + 1 - i), 0);
    return ((soma * 10) % 11) % 10;
  };
  const primeiro = digito(base9);
  return `${primeiro}${digito(base9 + primeiro)}`;
}

export function cpfValido(cpf) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  return digitosVerificadores(cpf.slice(0, 9)) === cpf.slice(9);
}
