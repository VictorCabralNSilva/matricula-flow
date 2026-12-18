# Como funciona a Central

| Camada | Implementação | Responsabilidade |
|---|---|---|
| Entradas | fixtures/ e public/data.js | Casos sintéticos e dois formatos de webhook |
| Motor | public/app.js: central() | Reconciliar fontes e determinar o estado esperado |
| Interface | public/index.html, styles.css, app.js | Fila, matrículas, eventos, histórico e suporte |
| Classificação | public/app.js: supportModel() | Estimar o tom. Compor resposta no modo web |
| Geração local | server.py e regras-ia.json | Solicitar ao llama.cpp texto restrito aos fatos |
| Auditoria | estado em memória | Guardar cada tentativa e retorno, com horário |
| Validação | testes.cjs | 30 condições reproduzíveis |

Dados incompletos exigem investigação. E-mails parecidos exigem confirmação humana. Reembolso de uma compra não prova ausência de outros direitos. Um acesso expirado no recorte não autoriza retirar o grupo. A confirmação da comunidade é distinta do primeiro login.

O protótipo não promete impacto medido. O objetivo do piloto é reduzir tempo de acesso, reprocessamentos manuais e volume de solicitações relacionadas a acesso.
