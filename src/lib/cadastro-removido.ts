// Quando o cliente ou o carro de uma OS sumiu do cadastro.
//
// `ServiceOrder.CustomerId` e `VehicleId` são `Guid` obrigatórios, mas NÃO têm chave estrangeira no
// banco — o vínculo entre módulos é "Guid solto, sem navegação", para os módulos compilarem
// isolados. O índice existe; a trava, não. Então apagar um cliente deixa em pé toda OS e todo carro
// que apontavam para ele, e o backend passa a devolver `cliente: null` (ele sempre disse a verdade:
// `ClienteResumo? Cliente`).
//
// Aconteceu de verdade em 21/12/2026: a limpeza dos dados de demonstração apagou clientes pelo
// telefone `558591…` e manteve um carro cuja placa não casava com `MAR`/`DEM`, porque fora criado à
// mão pela tela e não pelo seed. O resultado foi tela branca com
// `Cannot read properties of null (reading 'telefone')` numa OS com o carro no pátio.
//
// Os textos vivem aqui, e não espalhados, por um motivo: numa lista de 40 linhas a frase tem de ser
// a MESMA, curta, e dizer que o problema é de cadastro — "—" faria o campo parecer vazio, e campo
// vazio ninguém conserta.

/** Falta a linha do cliente. Curto para caber em célula de tabela e em cartão de 390 px. */
export const CLIENTE_REMOVIDO = "Cliente removido";

/** Falta a linha do veículo. */
export const CARRO_REMOVIDO = "Carro removido";

/** Nome do cliente, ou o aviso de que o cadastro sumiu. Nunca devolve vazio. */
export function nomeDoCliente(cliente: { nome: string } | null | undefined): string {
    return cliente?.nome?.trim() || CLIENTE_REMOVIDO;
}

/**
 * Como o carro se chama numa linha de lista: família quando existe (é o que a oficina fala —
 * "Civic", não "Civic 2.0 EXL CVT"), senão o modelo completo.
 */
export function nomeDoCarro(veiculo: { familia: string; modelo: string } | null | undefined): string {
    if (!veiculo) return CARRO_REMOVIDO;
    return veiculo.familia?.trim() || veiculo.modelo?.trim() || CARRO_REMOVIDO;
}
