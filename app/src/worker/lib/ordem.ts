/** O banco ordena letras acentuadas no fim da lista ("Água" depois de "Viagens"); aqui segue o português. */
export const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, "pt-BR");
