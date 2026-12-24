// RNF010: mascaramento visual do ranking. "Marcos Klein" -> "M***s"
export function mascararNome(nome) {
  const [primeiro] = nome.trim().split(/\s+/);
  const letras = [...primeiro];
  return `${letras[0]}***${letras.length > 1 ? letras.at(-1) : ''}`;
}

// "Bruno Farias Pereira" -> "B. Pereira"
export function abreviarNome(nome) {
  const partes = nome.trim().split(/\s+/);
  return partes.length > 1 ? `${[...partes[0]][0]}. ${partes.at(-1)}` : partes[0];
}
