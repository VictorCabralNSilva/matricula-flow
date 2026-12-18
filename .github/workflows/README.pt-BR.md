# Matrícula Flow

Central de acessos para uma operação educacional fictícia. Projeto de portfólio de Victor Cabral.

## Problema

Quando pagamentos, catálogo de ofertas e perfis ficam em plataformas diferentes, uma matrícula aprovada pode continuar sem acesso. Uma compra reembolsada também pode manter um acesso que exige revisão. A central cruza as fontes, organiza as exceções e registra as decisões.

## Demonstração

Os CSVs e webhooks são sintéticos. O simulador usa uma data-base fixa de 15/12/2030, sem integrar sistemas reais. Nenhum e-mail é enviado ou acesso externo alterado.

1. Abra **Pendências** e a Campanha Especial. Cadastre a regra uma vez, confirme as plataformas e simule a falha inicial de Natalia.
2. Confira as duas inclusões concluídas. Repita somente a tentativa de Natalia. Abra o histórico para ver as tentativas 1, 1 e 2.
3. Em Camila, simule outro direito vigente e preserve o acesso. Se simular uma consulta completa sem direitos adicionais, a remoção exige aprovação explícita.
4. Em Sofia, comprove as duas contas antes de associar o perfil. Hugo e Tiago continuam em investigação enquanto faltarem evidências.
5. Reenvie um dos eventos em **Eventos**. A matrícula permanece no mesmo estado. O histórico registra a repetição.
6. No assistente, escolha um caso novo e digite um nome e mensagem fictícios.

## Arquitetura

```mermaid
flowchart TD
  A["CSV de vendas + eventos de pagamento"] --> B["Normalização e conciliação"]
  C["Catálogo de ofertas"] --> D["Motor de regras"]
  E["Perfis e grupos"] --> D
  B --> D
  D --> F{"Acesso esperado e confirmado?"}
  F -->|Sim| G["Estado coerente"]
  F -->|Não| H["Fila de exceções"]
  H --> I["Tentativa controlada ou revisão humana"]
  I --> J["Histórico de ações"]
  D --> K["Fatos verificados"]
  K --> L["Assistente de suporte"]
  L --> M["Resposta para revisão"]
```

O motor em JavaScript determina pagamento, identidade, regra de oferta, vigência, grupo e proteções por outros direitos. A fila mostra o que está pendente. A tentativa individual e a reexecução de webhooks não repetem efeitos indevidos. O histórico fica em memória.

O classificador Naive Bayes estima o tom da mensagem. No navegador, combina frases verificáveis. Em modo local, o Qwen3-0.6B Q8 em llama.cpp gera explicação e resposta com gramática restrita. O modelo não altera grupos, não executa ferramentas e não envia mensagens.

## Executar

Requisitos de desenvolvimento: Node.js 18+ para os testes e Python 3.10+ para servir a aplicação.

```bash
npm test
python -m http.server 3100 --bind 127.0.0.1 --directory public
```

Abra http://127.0.0.1:3100. Essa execução utiliza somente o classificador no navegador.

### Geração local com Qwen3

Baixe os binários oficiais do [llama.cpp](https://github.com/ggml-org/llama.cpp/releases) compatíveis com sua CPU e o arquivo [Qwen3-0.6B-Q8_0.gguf](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF). Não é preciso instalar dependências Python externas.

Em um terminal, inicie o modelo:

```bash
llama-server -m models/qwen.gguf --host 127.0.0.1 --port 18752 -c 1536 -t 4 -ngl 0
```

Em outro terminal, execute (encerre previamente o servidor estático se ocupar a porta 3100):

```bash
python server.py
```

Abra http://127.0.0.1:3100. O cabeçalho do assistente indica Qwen3 local; caso o modelo esteja indisponível, a aplicação informa a falha. Os pesos e binários não integram o repositório. Use exclusivamente dados fictícios; não exponha o servidor local à internet.

## Testes

`npm test` executa 30 verificações do motor, incluindo normalização, vencimento, deduplicação, falha isolada, vínculo de identidade e proteção de acessos sobrepostos.

## Limites e próximos passos

Protótipo em memória, sem banco, autenticação de operadores ou integrações externas. O assistente local usa respostas restringidas por uma base pequena de fatos. Para produção, eu implementaria conectores autenticados, idempotência persistente, políticas de acesso, trilha de auditoria persistente e base de conhecimento validada pela equipe. Acompanharia tempo até confirmação do grupo, intervenções manuais e chamados de acesso a cada 100 vendas. Ainda não há resultados de um piloto real.

Este projeto representa uma operação educacional fictícia. Identidade gráfica e exemplos foram preparados para o portfólio. Nenhuma empresa é representada.
