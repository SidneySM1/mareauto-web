// O MAPA `fields` DO 400, transformado no que a tela precisa.
//
// A API devolve validação no formato `{ error, code, fields }` (API.md §0), e `fields` é
// campo → mensagem: `{"cnpj": "CNPJ inválido. Confira os 14 dígitos."}`. É esse mapa que faz o
// Input ficar vermelho com a explicação embaixo, em vez de um aviso genérico flutuando no canto.
//
// POR QUE ISTO VIROU UM ARQUIVO. O dono relatou em 13/12/2026, em /configuracoes: salvou com o CNPJ
// todo em zeros, levou "Confira os campos destacados" — *"porém não destacou campo nenhum"*. O
// servidor estava certo e mandava o `fields` com o campo e o motivo; a aba Oficina é que nunca o
// lia. A função existia, mas morava dentro de `parametros-form.tsx`, então só aquela aba
// enxergava — e uma tela que promete "campos destacados" sem conseguir destacar é pior que uma que
// não promete nada: a pessoa procura um destaque que não existe e conclui que o sistema travou.
import { ApiError } from "@/lib/api/client";

/**
 * Os campos recusados pelo servidor, ou um mapa vazio.
 *
 * Vazio para qualquer erro que não seja de validação (rede fora, 500, timeout): ali não há campo
 * culpado, e inventar um mandaria a pessoa corrigir o que está certo.
 */
export function camposComErro(erro: unknown): Record<string, string> {
    return erro instanceof ApiError ? (erro.fields ?? {}) : {};
}

/**
 * Se este erro aponta ALGUM campo. É o que decide entre "Confira os campos destacados" — que só
 * pode ser dito quando existe destaque — e um aviso comum.
 */
export function temCampoDestacado(erro: unknown): boolean {
    return Object.keys(camposComErro(erro)).length > 0;
}
