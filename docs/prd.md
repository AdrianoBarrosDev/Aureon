PRD — Aureon
Plataforma Local de Controle Financeiro Pessoal e Gestão de Investimentos

Versão: 3.1
Status: Ativo
Tipo: Aplicação web local e responsiva
Modelo de utilização: Multi-usuário (multi-tenant lógico local)
Modelo de armazenamento: SQLite
Formato complementar: JSON
Mercado inicial: Brasil
Modelo de acesso: Gratuito

1. Visão do produto
1.1. Objetivo

Desenvolver uma aplicação local de controle financeiro pessoal e acompanhamento de investimentos, permitindo que cada usuário tenha uma visão clara, centralizada e organizada de sua situação financeira, com isolamento completo dos seus dados.

A aplicação deverá permitir o cadastro manual de rendimentos, despesas e movimentações de investimentos, além de oferecer ferramentas para acompanhar a evolução patrimonial, rentabilidade da carteira, lucros, prejuízos e recebimentos de dividendos.

O principal objetivo é proporcionar ao usuário uma visão completa de sua vida financeira, ajudando-o a entender como seu patrimônio está evoluindo e como seus investimentos estão performando.

1.2. Proposta de valor

O Aureon deverá permitir que o usuário consiga responder facilmente às seguintes perguntas:

Quanto dinheiro eu tenho atualmente?
Quanto recebo mensalmente?
Quanto gasto mensalmente?
Quanto tenho investido?
Quanto minha carteira vale atualmente?
Quanto ganhei ou perdi com meus investimentos?
Quanto minha carteira valorizou ou desvalorizou neste mês?
Quanto recebi de dividendos?
Quanto tenho previsto para receber de dividendos?
Quais investimentos estão dando lucro?
Quais investimentos estão dando prejuízo?
Como meu patrimônio evoluiu nos últimos meses?

A experiência deverá priorizar simplicidade, clareza e facilidade de utilização.

1.3. Diretrizes do produto
A aplicação suportará múltiplas contas de usuários no mesmo banco SQLite local, com isolamento lógico estrito dos dados por usuário.
Haverá autenticação por usuário ou e-mail e senha, com sessão segura via Cookie HttpOnly (e suporte opcional a Bearer token).
Haverá auto-cadastro de novas contas (/register) quando habilitado pelo administrador, além de gerenciamento de usuários por administradores (papéis admin e member).
Operações destrutivas ou sensíveis (importação JSON, restauração física de backup, alteração de senha e exclusão de conta) exigirão confirmação da senha atual da conta autenticada.
A aplicação será executada localmente.
Não será necessário contratar hospedagem ou infraestrutura em nuvem.
Os dados serão armazenados localmente.
O SQLite será o banco de dados principal.
JSON poderá ser utilizado para exportação, importação e backups portáveis.
A aplicação deverá possuir mecanismos simples de backup e restauração.
A interface será desenvolvida para web.
A aplicação deverá ser responsiva e funcionar adequadamente em computadores, tablets e celulares.
O sistema deverá funcionar sem dependência de serviços externos para suas funcionalidades essenciais.
Integrações externas de dados financeiros serão opcionais.
Não haverá integração com a B3.
Não haverá integração com corretoras.
Não haverá módulo de Imposto de Renda.
Não haverá execução de operações financeiras.
1.4. Público-alvo

A aplicação será desenvolvida para uso pessoal ou familiar em rede local, atendendo um ou mais usuários independentes que desejam:

Organizar suas finanças.
Controlar rendimentos e despesas.
Acompanhar investimentos.
Monitorar lucros e prejuízos.
Controlar dividendos.
Acompanhar a evolução patrimonial.
Ter seus dados armazenados localmente.
Realizar backups de maneira simples.
2. Escopo do produto

A plataforma será dividida em sete grandes áreas:

Autenticação, contas e controle de acesso.
Dashboard financeiro.
Controle de finanças pessoais.
Gestão de investimentos.
Dividendos e rendimentos.
Análises e relatórios.
Backup e gerenciamento de dados.

Todas as áreas deverão utilizar uma fonte de dados centralizada, evitando divergências entre informações apresentadas em diferentes módulos.

3. Requisitos funcionais
3.1. Inicialização da aplicação

Objetivo: disponibilizar a aplicação localmente com estrutura multi-usuário segura, inicializando banco de dados, migrações versionadas e configurações padrão do sistema.

Funcionalidades
Inicialização da aplicação.
Carregamento do banco de dados local.
Verificação da existência do banco.
Criação automática da estrutura inicial e aplicação de migrações (incluindo migrações locais opcionais fora do versionamento).
Verificação de integridade do banco.
Inicialização das configurações padrão do sistema e geração segura de segredo de sessão quando necessário.
Tratamento de falhas na inicialização.
Requisitos
RF-001: A aplicação deve autenticar usuários por identificador (usuário ou e-mail) e senha antes de liberar acesso aos dados financeiros.
RF-002: A aplicação deve suportar auto-cadastro de contas (/register) quando o modo de registro estiver aberto e gerenciamento de usuários por administradores.
RF-003: A aplicação deve inicializar utilizando um banco de dados SQLite local.
RF-004: A aplicação deve criar a estrutura do banco automaticamente na primeira execução.
RF-005: A aplicação deve verificar a disponibilidade e integridade do banco durante a inicialização.
RF-006: A aplicação deve informar ao usuário quando houver problemas de acesso aos dados locais.
3.2. Dashboard financeiro

Objetivo: apresentar uma visão geral da situação financeira, centralizando as principais informações em um único ambiente.

O dashboard será a principal tela da aplicação.

3.2.1. Resumo patrimonial

Apresentar:

Patrimônio total.
Saldo financeiro disponível.
Total investido.
Valor atual dos investimentos.
Lucro ou prejuízo acumulado.
Rendimentos recebidos no mês.
Dividendos recebidos no mês.
Dividendos previstos.
3.2.2. Resumo mensal

Informações:

Total de rendimentos.
Total de despesas.
Saldo mensal.
Total de aportes realizados.
Rentabilidade da carteira.
Valorização ou desvalorização dos investimentos.
Dividendos recebidos.
Dividendos previstos.
3.2.3. Evolução patrimonial

Apresentar gráficos de evolução do patrimônio.

Filtros:

Últimos 30 dias.
Últimos 3 meses.
Últimos 6 meses.
Últimos 12 meses.
Ano atual.
Período personalizado.

O gráfico deverá diferenciar, quando possível, crescimento decorrente de aportes e valorização dos investimentos.

3.2.4. Distribuição patrimonial

Apresentar:

Dinheiro disponível.
Ações.
Fundos imobiliários.
ETFs.
Renda fixa.
Outros investimentos.
3.2.5. Resumo da carteira

Apresentar:

Principais ativos.
Ativos com maior valorização.
Ativos com maior desvalorização.
Rentabilidade geral.
Dividendos recebidos.
Próximos dividendos previstos.
3.2.6. Próximos eventos financeiros

Apresentar:

Dividendos anunciados.
Rendimentos previstos.
Despesas futuras cadastradas.
Outros eventos financeiros registrados.
Requisitos
RF-007: O sistema deve disponibilizar um dashboard financeiro.
RF-008: O dashboard deve apresentar o patrimônio total.
RF-009: O sistema deve apresentar o saldo financeiro disponível.
RF-010: O sistema deve apresentar o valor atual dos investimentos.
RF-011: O sistema deve apresentar lucro ou prejuízo da carteira.
RF-012: O sistema deve permitir visualizar informações por mês.
RF-013: O sistema deve apresentar gráficos de evolução patrimonial.
RF-014: O sistema deve apresentar a distribuição dos investimentos.
RF-015: O sistema deve apresentar os próximos dividendos previstos.
RF-016: O sistema deve permitir filtrar informações por período.
3.3. Controle de finanças pessoais

Objetivo: permitir o registro e acompanhamento das movimentações financeiras pessoais.

3.3.1. Cadastro de rendimentos

Exemplos:

Salário.
Freelances.
Pró-labore.
Aluguel recebido.
Rendimentos de investimentos.
Outras fontes de renda.

Informações:

Descrição.
Categoria.
Valor.
Data de recebimento.
Tipo de rendimento.
Recorrência.
Observações.
3.3.2. Cadastro de despesas

Exemplos:

Moradia.
Alimentação.
Transporte.
Saúde.
Educação.
Lazer.
Assinaturas.
Outras despesas.

Informações:

Descrição.
Categoria.
Valor.
Data.
Vencimento, quando aplicável.
Status de pagamento.
Recorrência.
Observações.
3.3.3. Movimentações financeiras

Funcionalidades:

Registrar movimentações.
Editar movimentações.
Excluir movimentações.
Filtrar por período.
Filtrar por categoria.
Pesquisar por descrição.
Visualizar entradas e saídas.
Consultar histórico financeiro.
3.3.4. Resumo financeiro

Apresentar:

Total de rendimentos.
Total de despesas.
Saldo mensal.
Média de rendimentos.
Média de despesas.
Evolução financeira.
3.3.5. Recorrências

Permitir cadastrar rendimentos e despesas recorrentes.

Exemplos:

Salário mensal.
Aluguel.
Contas fixas.
Assinaturas.
Recebimentos recorrentes.
Requisitos
RF-017: O sistema deve permitir cadastrar rendimentos.
RF-018: O sistema deve permitir cadastrar despesas.
RF-019: O sistema deve permitir editar e excluir movimentações.
RF-020: O sistema deve disponibilizar categorias financeiras.
RF-021: O sistema deve apresentar o histórico de movimentações.
RF-022: O sistema deve permitir filtrar movimentações por período.
RF-023: O sistema deve calcular o saldo mensal.
RF-024: O sistema deve permitir cadastrar movimentações recorrentes.
RF-025: O sistema deve apresentar gráficos de rendimentos e despesas.
3.4. Gestão de investimentos

Objetivo: permitir cadastrar investimentos e acompanhar sua evolução financeira.

3.4.1. Classes de ativos

Inicialmente:

Ações brasileiras.
Fundos imobiliários (FIIs).
ETFs.
BDRs.
Renda fixa.
Outros investimentos cadastrados manualmente.
3.4.2. Cadastro de ativos

Informações:

Nome do ativo.
Código de negociação (ticker).
Tipo de ativo.
Quantidade.
Preço de aquisição.
Data da aquisição.
Corretora, opcional.
Observações.

O usuário poderá cadastrar ativos manualmente ou selecionar ativos de um catálogo, quando disponível.

3.4.3. Registro de operações

Permitir registrar:

Compras.
Vendas.

Informações:

Ativo.
Tipo de operação.
Quantidade.
Preço unitário.
Data da operação.
Taxas e custos.
Observações.
3.4.4. Preço médio

O sistema deverá calcular automaticamente o preço médio considerando:

Quantidade adquirida.
Preço de aquisição.
Custos de aquisição.
Operações de compra e venda.
Eventos que alterem a quantidade, quando suportados.
3.4.5. Acompanhamento da rentabilidade

Apresentar:

Quantidade atual.
Preço médio.
Cotação atual.
Valor total investido.
Valor atual.
Lucro ou prejuízo financeiro.
Rentabilidade percentual.
Histórico de valorização.
Dividendos recebidos.
3.4.6. Evolução da carteira

Apresentar:

Patrimônio investido.
Valor atual da carteira.
Valorização ou desvalorização.
Rentabilidade mensal.
Rentabilidade acumulada.
Histórico de aportes.
Evolução por período.
3.4.7. Histórico de operações
Listagem de compras.
Listagem de vendas.
Filtros por ativo.
Filtros por período.
Filtros por tipo de operação.
Edição de operações.
Exclusão de operações.
Requisitos
RF-026: O sistema deve permitir cadastrar investimentos.
RF-027: O sistema deve permitir cadastrar diferentes classes de ativos.
RF-028: O sistema deve permitir registrar compras.
RF-029: O sistema deve permitir registrar vendas.
RF-030: O sistema deve calcular o preço médio.
RF-031: O sistema deve apresentar o valor investido.
RF-032: O sistema deve apresentar o valor atual dos investimentos.
RF-033: O sistema deve calcular lucro ou prejuízo por ativo.
RF-034: O sistema deve calcular a rentabilidade percentual.
RF-035: O sistema deve apresentar o histórico de operações.
RF-036: O sistema deve apresentar a evolução da carteira.
RF-037: O sistema deve permitir consultar o desempenho individual dos ativos.
RF-038: O sistema deve permitir cadastrar ativos manualmente.
3.5. Dividendos e proventos

Objetivo: permitir acompanhar dividendos recebidos e pagamentos previstos.

3.5.1. Cadastro manual

Informações:

Ativo.
Tipo de provento.
Valor por cota ou ação.
Quantidade considerada.
Valor total.
Data-com.
Data ex.
Data de pagamento.
Status do pagamento.
3.5.2. Dividendos previstos

Apresentar:

Nome do ativo.
Quantidade considerada.
Valor anunciado por ação ou cota.
Valor total previsto.
Data-com.
Data ex.
Data de pagamento.
Status.
3.5.3. Histórico
Total recebido.
Dividendos por ativo.
Dividendos por mês.
Dividendos por ano.
Evolução dos recebimentos.
Média mensal.
3.5.4. Calendário

Apresentar:

Próximos pagamentos.
Pagamentos recebidos.
Pagamentos pendentes.
Valores previstos.
3.5.5. Renda passiva

Apresentar:

Dividendos recebidos no mês.
Dividendos recebidos no ano.
Média mensal.
Evolução da renda passiva.
Projeções baseadas nos rendimentos conhecidos.
3.5.6. Estratégia de obtenção

A primeira versão deverá funcionar integralmente com cadastro manual.

A arquitetura poderá permitir integração futura com APIs de dados financeiros.

A integração será opcional e não poderá ser uma dependência do funcionamento da aplicação.

Requisitos
RF-039: O sistema deve permitir cadastrar dividendos manualmente.
RF-040: O sistema deve permitir cadastrar diferentes tipos de proventos.
RF-041: O sistema deve apresentar dividendos previstos.
RF-042: O sistema deve apresentar histórico de dividendos recebidos.
RF-043: O sistema deve apresentar calendário de pagamentos.
RF-044: O sistema deve calcular valores previstos considerando a posição do usuário.
RF-045: O sistema deve apresentar a evolução da renda passiva.
RF-046: O sistema deve diferenciar valores previstos e recebidos.
RF-047: O sistema deve permitir consultar dividendos por ativo e período.
RF-048: A arquitetura deverá permitir futura integração com provedores externos.
3.6. Consulta e acompanhamento de ativos

Objetivo: disponibilizar informações de mercado para acompanhamento dos investimentos.

Funcionalidades
Pesquisa de ativos por ticker.
Pesquisa por nome.
Cotação dos ativos.
Histórico de preços.
Variação diária.
Variação mensal.
Variação anual.
Informações básicas da empresa ou fundo.
Indicadores fundamentalistas básicos.
Histórico de dividendos anunciados, quando disponível.
Histórico de resultados, quando disponível.
Requisitos
RF-049: O sistema deve permitir consultar ativos financeiros.
RF-050: O sistema deve apresentar cotações conforme a disponibilidade das fontes de dados.
RF-051: O sistema deve apresentar histórico de preços.
RF-052: O sistema deve apresentar informações básicas dos ativos.
RF-053: O sistema deve permitir atualização manual de cotações.
3.7. Análise de desempenho

Objetivo: permitir compreender o desempenho dos investimentos e do patrimônio.

Funcionalidades

Análise mensal:

Evolução da carteira no mês.
Resultado financeiro.
Rentabilidade percentual.
Aportes realizados.
Dividendos recebidos.
Comparação com meses anteriores.

Análise por ativo:

Valor investido.
Valor atual.
Lucro ou prejuízo.
Rentabilidade.
Participação na carteira.

Análise geral:

Evolução patrimonial.
Rentabilidade acumulada.
Distribuição dos investimentos.
Renda passiva.
Evolução dos aportes.
Requisitos
RF-054: O sistema deve apresentar análises mensais.
RF-055: O sistema deve permitir consultar o desempenho individual dos ativos.
RF-056: O sistema deve apresentar comparações entre períodos.
RF-057: O sistema deve apresentar gráficos históricos.
RF-058: O sistema deve diferenciar valorização e aportes.
3.8. Relatórios e exportação

Objetivo: permitir consultar e exportar informações financeiras.

Funcionalidades
Relatório patrimonial.
Relatório de rendimentos.
Relatório de despesas.
Relatório de investimentos.
Relatório de operações.
Relatório de dividendos.
Exportação de movimentações.
Exportação em CSV ou Excel.
Requisitos
RF-059: O sistema deve disponibilizar relatórios financeiros.
RF-060: O sistema deve permitir filtrar relatórios por período.
RF-061: O sistema deve permitir exportar informações financeiras.
RF-062: O sistema deve apresentar informações organizadas e consistentes.
3.9. Backup e gerenciamento de dados

Objetivo: permitir que os usuários protejam suas informações financeiras, separando portabilidade individual em JSON de backups físicos completos do SQLite.

Este módulo será essencial, pois todos os dados estarão armazenados localmente.

3.9.1. Backup físico (Administradores)

Funcionalidades:

Criar backup manual do banco SQLite (restrito a usuários admin).
Listar e baixar arquivos de backup físico (restrito a usuários admin).
Identificar data e horário do backup.

3.9.2. Restauração física (Administradores)

Funcionalidades:

Selecionar arquivo de backup físico (restrito a usuários admin).
Exigir confirmação explícita e senha atual do administrador autenticado.
Validar arquivo antes da restauração.
Criar backup preventivo do banco atual.
Restaurar os dados e executar migrações pendentes.
Verificar integridade após a restauração.

3.9.3. Exportação e importação (Portabilidade JSON por conta)

Permitir:

Exportar exclusivamente os dados do usuário autenticado em JSON (versão 2.0, com leitura retrocompatível da versão 1.0).
Importar dados de um arquivo JSON válido para a conta autenticada mediante confirmação da senha atual, substituindo apenas os dados do usuário e remapeando IDs para evitar colisões entre contas.
Exportar relatórios em CSV.
Exportar informações para Excel, quando suportado.
Validar estrutura dos arquivos importados.
Identificar versões de arquivos de backup.
3.9.4. Backup automático

A aplicação poderá disponibilizar opções de backup automático:

Ao iniciar a aplicação.
Ao fechar a aplicação, quando tecnicamente possível.
Periodicamente, enquanto estiver em execução.
Antes de operações importantes de restauração ou migração.

O usuário deverá poder configurar a frequência e o diretório de armazenamento, quando suportado pelo ambiente.

Requisitos
RF-063: O sistema deve permitir que administradores criem, listem e baixem backups físicos manuais do banco SQLite.
RF-064: O sistema deve permitir que administradores restaurem backups físicos mediante confirmação da senha atual.
RF-065: O sistema deve permitir que cada usuário exporte seus próprios dados em JSON com isolamento por conta.
RF-066: O sistema deve validar arquivos JSON antes de importá-los, exigindo confirmação da senha atual do usuário e evitando colisões de identificadores entre contas.
RF-067: O sistema deve permitir exportar relatórios em CSV.
RF-068: O sistema deve informar a data do último backup.
RF-069: O sistema deve permitir configurar backups automáticos.
RF-070: O sistema deve verificar a integridade dos dados após restauração.
RF-071: O sistema deve identificar a versão do formato de backup.
3.10. Configurações da aplicação

Objetivo: permitir personalizar o comportamento individual da conta e as configurações globais do sistema.

Funcionalidades
Configuração de moeda e taxa CDI anual por usuário (user_settings).
Configuração de formato de data e preferências visuais por usuário.
Configuração de origens permitidas na rede local e modo de cadastro (open ou admin_only) no sistema (system_settings, restrito a admin).
Configuração de backups e diretório de backup.
Configuração de provedores externos, quando disponíveis.
Configuração de atualização de cotações.
Gerenciamento de categorias financeiras próprias do usuário.
Requisitos
RF-072: O sistema deve disponibilizar configurações pessoais por usuário e configurações globais de sistema restritas a administradores.
RF-073: O sistema deve permitir configurar preferências regionais e financeiras por usuário.
RF-074: O sistema deve permitir configurar o comportamento de backups.
RF-075: O sistema deve permitir configurar integrações externas opcionais.
3.11. Administração operacional

Objetivo: permitir manutenção técnica da aplicação.

Funcionalidades
Consulta de logs.
Monitoramento de erros.
Gerenciamento do catálogo de ativos do usuário.
Monitoramento de provedores externos.
Verificação de integridade do banco.
Gerenciamento de categorias financeiras do usuário.
Requisitos
RF-076: O sistema deve disponibilizar informações operacionais.
RF-077: O sistema deve registrar erros relevantes.
RF-078: O sistema deve permitir gerenciar o catálogo de ativos por usuário.
RF-079: O sistema deve permitir verificar a integridade do banco de dados.
3.12. Autenticação, contas e controle de acesso

Objetivo: garantir acesso autenticado, gestão de contas e isolamento estrito de dados entre usuários no mesmo banco local.

Funcionalidades
Login com nome de usuário ou e-mail e senha.
Auto-cadastro de novas contas (/register) quando o modo de registro estiver configurado como aberto (open), atribuindo papel admin automaticamente caso seja o primeiro usuário do banco.
Alteração de dados do perfil (nome e e-mail) e troca de senha com invalidação de sessões anteriores (token_version).
Encerramento de sessão (logout) com limpeza de cache do navegador.
Painel administrativo de usuários (/settings/users) restrito a administradores para criar, editar, ativar/desativar, redefinir senha, alterar papel (admin/member) e excluir contas.
Bloqueio de auto-desativação, auto-exclusão e remoção/rebaixamento do último administrador ativo.
Requisitos
RF-080: O sistema deve autenticar usuários via senha com hash seguro (scrypt) e sessão em Cookie HttpOnly (com suporte opcional a Bearer token).
RF-081: O sistema deve isolar estritamente todos os dados financeiros, cartões, investimentos, dividendos, snapshots e configurações por user_id.
RF-082: O sistema deve permitir o auto-cadastro de usuários como member quando registration_mode for 'open', retornando erro de permissão quando definido como 'admin_only'.
RF-083: O sistema deve permitir que usuários autenticados atualizem nome, e-mail e senha em Minha Conta.
RF-084: O sistema deve invalidar sessões antigas quando a senha for alterada ou quando o administrador desativar a conta, alterar seu papel ou redefinir sua senha.
RF-085: O sistema deve restringir o gerenciamento de usuários, configurações de sistema e backup/restauração física a contas com papel admin.
RF-086: O sistema deve exigir confirmação da senha atual da conta autenticada em ações destrutivas (importação JSON, restauração física de backup e exclusão de conta).
3.13. Contas Família

Objetivo: permitir que usuários se organizem em núcleos familiares sobre a arquitetura multi-usuário atual, preservando 100% o isolamento individual das contas pessoais enquanto oferece aos responsáveis visão consolidada somente leitura do ecossistema financeiro familiar.

Funcionalidades
Criação de uma família e gestão de convites recebidos centralizadas em Ajustes (/settings -> /settings/family) para usuários sem família (o botão Família não aparece no menu lateral até o usuário criar uma família ou aceitar um convite).
Convite de contas já existentes por nome de usuário ou e-mail com validade de 7 dias, notificação no sininho/badge de Ajustes e consentimento explícito com aviso de privacidade antes do aceite.
Criação de novas contas já vinculadas à família (com papel global member e categorias padrão), respeitando system_settings.registration_mode (quando 'admin_only', restrita a responsáveis que também sejam admin do sistema).
Dois papéis familiares desacoplados do papel global do sistema (users.role): Responsável (responsible, podendo haver um ou mais na mesma família) e Membro (member).
Visão consolidada somente leitura (/family) exclusiva para Responsáveis abrangendo Dashboard patrimonial, Finanças (despesas, receitas, fluxo e analytics com categorias agrupadas por nome normalizado), Cartões de Crédito/VR (faturas e analytics), Investimentos (Renda Variável consolidada por ticker ou por membro e Renda Fixa) e Proventos — com filtro de escopo ("Toda a Família" ou integrante específico) e comparativo entre membros.
Visão limpa de grupo (/family) para Membros não-responsáveis exibindo apenas nome da família, participantes e opção para sair da família, sem acesso a nenhum dado financeiro de terceiros.
Gestão familiar pelos Responsáveis: renomear família, promover/rebaixar papéis, remover integrantes, cancelar convites pendentes e excluir a família (mediante senha atual), preservando integralmente as contas e os dados financeiros individuais.
Requisitos
RF-087: Usuários sem família não devem ver o item Família no menu lateral; a criação de família e a resposta a convites devem ocorrer em Ajustes (/settings/family).
RF-088: Um usuário pode pertencer a no máximo uma família por vez, e qualquer família ativa com integrantes deve manter ao menos um Responsável.
RF-089: Apenas Responsáveis da família podem acessar endpoints consolidados e funções de gestão familiar; Membros e usuários externos devem ser bloqueados com HTTP 403 e acessos a recursos de outra família com HTTP 404.
RF-090: Toda visualização consolidada de dados de terceiros deve ser estritamente somente leitura.
RF-091: O aceite de convite para contas existentes deve exigir consentimento explícito e cancelar automaticamente demais convites pendentes recebidos pelo usuário.
RF-092: A exclusão de uma família, remoção de membro ou saída da família deve preservar integralmente as contas e todos os dados financeiros pessoais de cada usuário.
RF-093: Caso um administrador exclua a conta do último Responsável de uma família via /settings/users, o sistema deve promover automaticamente o membro mais antigo a Responsável ou dissolver a família caso fique vazia.
4. Regras de negócio
RN-001 — Múltiplas contas e isolamento de dados

A aplicação suportará múltiplas contas de usuários locais com papéis admin e member, mantendo isolamento lógico estrito por user_id em todos os módulos (finanças, cartões, investimentos, dividendos, snapshots e configurações pessoais), impedindo acesso cruzado entre contas.

RN-002 — Armazenamento local

Todos os dados financeiros deverão ser armazenados localmente, utilizando SQLite como banco de dados principal.

RN-003 — Patrimônio total

O patrimônio total deverá considerar o saldo financeiro disponível e o valor atual dos investimentos cadastrados, evitando duplicidade de valores.

RN-004 — Rendimentos

Os rendimentos deverão ser contabilizados conforme a data efetiva de recebimento.

RN-005 — Despesas

As despesas deverão ser consideradas no período correspondente, respeitando o status de pagamento e as regras de competência definidas.

RN-006 — Preço médio

O preço médio deverá ser calculado com base nas operações de aquisição e nas regras específicas aplicáveis ao ativo.

RN-007 — Lucro e prejuízo não realizado

O lucro ou prejuízo não realizado deverá ser calculado comparando o valor atual dos ativos com seu custo de aquisição ajustado.

RN-008 — Lucro e prejuízo realizado

O resultado realizado deverá ser calculado com base nas operações de venda, considerando o custo de aquisição correspondente e os custos da operação.

RN-009 — Rentabilidade

A rentabilidade da carteira deverá ser calculada sem considerar aportes como ganhos de investimento.

O sistema deverá diferenciar valorização, fluxos de capital e rendimentos.

RN-010 — Aportes

Aportes realizados não deverão ser considerados automaticamente como rentabilidade positiva.

RN-011 — Dividendos previstos

Dividendos anunciados deverão ser considerados previstos, não recebidos.

RN-012 — Dividendos recebidos

Os dividendos somente serão considerados recebidos quando registrados ou confirmados pelo usuário.

RN-013 — Posição na data-com

O sistema deverá considerar a posição do usuário na data-com para calcular os direitos aos proventos, respeitando os eventos e as operações registrados.

RN-014 — Cotações

As cotações deverão apresentar sua data e horário de referência.

RN-015 — Ativos sem cotação

O sistema deverá permitir informar manualmente o valor atual de ativos sem cotação disponível.

RN-016 — Ausência de integração

O sistema não realizará sincronização automática com corretoras ou com a B3.

RN-017 — Gratuidade

Todas as funcionalidades disponibilizadas deverão ser gratuitas.

RN-018 — Integridade financeira

As operações financeiras deverão ser processadas utilizando transações no banco de dados, garantindo consistência.

RN-019 — Separação entre finanças pessoais e investimentos

Transferências entre dinheiro disponível e investimentos não deverão ser contabilizadas como novas receitas ou despesas.

Dividendos deverão ser reconhecidos como rendimentos de investimentos sem duplicar o patrimônio quando o dinheiro recebido passar a compor o saldo disponível.

RN-020 — Backup e portabilidade por escopo

Cada usuário deverá conseguir exportar e importar uma cópia completa dos seus próprios dados em JSON sem afetar outras contas. O backup e a restauração físicos do banco SQLite completo serão restritos a administradores (admin).

RN-021 — Independência de serviços externos

A aplicação deverá continuar funcionando para cadastro, consulta e cálculos mesmo quando não houver conexão com a internet.

RN-022 — Contas Família, privacidade e somente leitura

O vínculo familiar é modelado em tabelas dedicadas (`families`, `family_members`, `family_invites`) sem alterar a tabela `users` nem acoplar o papel familiar ao JWT. Todas as telas pessoais permanecem 100% isoladas (`WHERE user_id = req.user.id`). Na visão consolidada (`/family`), apenas Responsáveis visualizam dados de terceiros em modo exclusivamente somente leitura, aplicando as regras contábeis individuais (VR fora do caixa bancário, faturas elegíveis e taxa CDI individual de cada conta) antes da soma consolidada e unificando categorias homônimas por nome normalizado.

5. Arquitetura e armazenamento de dados
5.1. Diretriz arquitetural

A aplicação deverá seguir uma arquitetura local-first, com separação clara entre:

Interface do usuário.
Regras de negócio.
Motor financeiro.
Camada de persistência.
Integrações externas opcionais.

O sistema deverá evitar dependências desnecessárias de infraestrutura em nuvem.

5.2. Banco de dados

O SQLite será o banco de dados principal.

Responsabilidades:

Armazenar rendimentos.
Armazenar despesas.
Armazenar operações de investimentos.
Armazenar ativos.
Armazenar dividendos.
Armazenar histórico de cotações.
Armazenar configurações.
Armazenar históricos patrimoniais.

Diretrizes:

Utilizar chaves primárias.
Definir relacionamentos entre entidades.
Utilizar integridade referencial.
Utilizar transações.
Criar índices para consultas frequentes.
Utilizar migrações versionadas.
Habilitar mecanismos de integridade e recuperação apropriados.
Evitar armazenamento de valores monetários utilizando ponto flutuante binário.

Valores financeiros deverão utilizar representação decimal adequada ou unidades monetárias inteiras, conforme a definição da TechSpec.

5.3. Utilização de JSON

JSON deverá ser utilizado como formato complementar.

Casos de uso:

Exportação completa de dados.
Importação de dados.
Backups portáveis.
Migração de informações.
Compartilhamento de configurações.
Exportação de estruturas específicas.

O JSON não deverá substituir o SQLite como banco principal.

5.4. Estrutura de armazenamento

A aplicação deverá manter uma estrutura organizada de arquivos locais.

Exemplo conceitual:

text
aureon/
├── database/
│   └── aureon.db
├── backups/
│   ├── backup-2026-11-26.db
│   └── backup-2026-11-26.json
├── exports/
│   ├── investimentos.csv
│   └── movimentacoes.csv
├── logs/
│   └── application.log
└── config/
    └── settings.json


A localização definitiva deverá ser definida na TechSpec de acordo com o ambiente de execução.

5.5. Segurança dos dados locais
As senhas de acesso devem ser armazenadas exclusivamente com hash criptográfico (scrypt) e jamais em texto puro ou versionadas no repositório Git.
Os dados não deverão ser enviados a servidores externos sem necessidade e autorização.
APIs externas deverão receber apenas os parâmetros necessários para consulta.
O banco deverá possuir backups físicos gerenciados por administradores e exportação JSON isolada por usuário.
O sistema deverá proteger os arquivos de dados contra sobrescritas acidentais e exigir confirmação de senha em ações destrutivas.
A aplicação deverá validar arquivos importados.
A restauração deverá ocorrer de forma segura.
A aplicação deverá tratar corretamente falhas de gravação e encerramentos inesperados.
5.6. Histórico e integridade

O sistema deverá preservar os registros financeiros de maneira consistente.

Edições e exclusões de operações deverão provocar os recálculos necessários.

A aplicação deverá utilizar transações para impedir que uma operação parcialmente concluída deixe o banco inconsistente.

6. Motor financeiro centralizado

A aplicação deverá possuir um núcleo responsável pelos cálculos financeiros.

Responsabilidades:

Calcular patrimônio total.
Calcular saldo financeiro.
Calcular posição dos ativos.
Calcular preço médio.
Calcular valor investido.
Calcular valor atual.
Calcular lucro ou prejuízo realizado.
Calcular lucro ou prejuízo não realizado.
Calcular valorização.
Calcular rentabilidade.
Consolidar dividendos.
Consolidar rendimentos e despesas.
Gerar históricos patrimoniais.
Princípios
Aportes não são rentabilidade.
Valorização não é aporte.
Lucro realizado não é lucro não realizado.
Dividendos previstos não são dividendos recebidos.
Transferências entre contas e investimentos não devem duplicar receitas ou despesas.
Todos os módulos deverão utilizar as mesmas regras de cálculo.
Os cálculos deverão possuir testes automatizados.
O banco deverá preservar a consistência dos registros financeiros.
7. Requisitos não funcionais
7.1. Usabilidade
RNF-001: A interface deverá ser simples, intuitiva e organizada.
RNF-002: O dashboard deverá priorizar informações relevantes.
RNF-003: O usuário deverá conseguir cadastrar movimentações com poucos passos.
RNF-004: Gráficos e indicadores deverão possuir informações explicativas.
RNF-005: A navegação deverá ser consistente entre os módulos.
7.2. Responsividade
RNF-006: A plataforma deverá ser desenvolvida inicialmente para navegadores web.
RNF-007: A interface deverá se adaptar a dispositivos móveis.
RNF-008: As principais funcionalidades deverão estar disponíveis em celulares.
RNF-009: Formulários, gráficos, tabelas e dashboards deverão possuir layouts adequados para telas menores.
RNF-010: A experiência mobile não deverá exigir recursos exclusivos de desktop.
7.3. Performance
RNF-011: O dashboard deverá carregar rapidamente.
RNF-012: Consultas financeiras deverão ser otimizadas.
RNF-013: Gráficos deverão utilizar consultas eficientes.
RNF-014: O sistema deverá utilizar cache quando apropriado.
7.4. Confiabilidade
RNF-015: O sistema deverá possuir mecanismos de backup.
RNF-016: O sistema deverá possuir monitoramento de erros.
RNF-017: O sistema deverá preservar o histórico de movimentações.
RNF-018: Operações financeiras deverão manter consistência.
RNF-019: Alterações em movimentações deverão refletir corretamente nos cálculos relacionados.
RNF-020: O sistema deverá realizar verificações de integridade do banco.
7.5. Compatibilidade
RNF-021: A aplicação deverá funcionar nos principais navegadores modernos.
RNF-022: A aplicação deverá suportar diferentes resoluções de tela.
RNF-023: A aplicação deverá permitir backup e restauração em instalações compatíveis.
7.6. Privacidade
RNF-024: Os dados financeiros deverão permanecer armazenados localmente.
RNF-025: A aplicação não deverá enviar dados financeiros pessoais a serviços externos sem necessidade e autorização.
RNF-026: Integrações externas deverão utilizar somente as informações estritamente necessárias para consulta.
8. Interface e experiência do usuário
8.1. Navegação principal

A estrutura de navegação deverá contemplar:

Telas públicas de acesso: Login (/login) e Cadastro (/register, quando habilitado).
Dashboard (/).
Finanças (/finances).
Cartões de Crédito e VR (/cards).
Investimentos (/investments, /stocks e histórico de operações).
Dividendos (/dividends).
Família (/family — exibida no menu lateral apenas para usuários vinculados a uma família).
Configurações (/settings), Conta Família (/settings/family), Categorias (/settings/categories), Minha Conta (/settings/account) e Gerenciamento de Usuários (/settings/users, restrito a admin).
8.2. Dashboard

O dashboard deverá apresentar:

Patrimônio total.
Saldo disponível.
Total investido.
Resultado da carteira.
Evolução patrimonial.
Rendimentos e despesas do mês.
Dividendos recebidos.
Próximos dividendos.
Distribuição dos investimentos.
Desempenho dos principais ativos.
8.3. Experiência de utilização

A interface deverá priorizar:

Cards com indicadores financeiros.
Gráficos de fácil compreensão.
Tabelas organizadas.
Filtros por período.
Busca de ativos.
Formulários simples.
Feedback visual.
Estados vazios orientativos.
Ações rápidas para registrar movimentações.
8.4. Responsividade

A experiência deverá funcionar adequadamente em:

Computadores.
Notebooks.
Tablets.
Smartphones.

A versão mobile deverá reorganizar os componentes para facilitar a visualização das informações e o cadastro de movimentações.

9. Priorização das funcionalidades
MVP — Primeira versão
Estrutura da aplicação
Inicialização local.
Criação automática do banco SQLite.
Configurações iniciais.
Navegação principal.
Dashboard
Patrimônio total.
Saldo disponível.
Total investido.
Resultado da carteira.
Evolução patrimonial.
Resumo mensal.
Distribuição dos investimentos.
Finanças pessoais
Cadastro de rendimentos.
Cadastro de despesas.
Histórico de movimentações.
Categorias financeiras.
Resumo mensal.
Investimentos
Cadastro de ações e FIIs.
Registro de compras.
Registro de vendas.
Cálculo de preço médio.
Cálculo de lucro ou prejuízo.
Valor atual dos investimentos.
Histórico de operações.
Desempenho individual dos ativos.
Dividendos
Cadastro manual de dividendos.
Registro de dividendos recebidos.
Cadastro de dividendos previstos.
Histórico de recebimentos.
Resumo mensal de dividendos.
Backup
Backup manual do banco.
Exportação JSON.
Restauração de backup.
Validação de integridade.
Fase 2 — Análises avançadas
Gráficos históricos avançados.
Análise mensal detalhada.
Comparação de períodos.
Calendário de dividendos.
Indicadores de renda passiva.
Histórico de cotações.
Cotação automática por provedor externo autorizado.
Distribuição patrimonial avançada.
Relatórios financeiros.
Exportação CSV e Excel.
Backup automático configurável.
Fase 3 — Evolução da plataforma
Cadastro de renda fixa.
Cadastro de ETFs e BDRs.
Mais classes de ativos.
Metas financeiras.
Controle de recorrências avançado.
Comparação com indicadores de mercado.
Notificações de dividendos.
Análises adicionais de carteira.
Integração opcional com API de dividendos.
Melhorias de experiência mobile.
10. Critérios gerais de aceitação

A primeira versão será considerada funcionalmente apta quando:

A aplicação iniciar localmente.
O banco SQLite for criado automaticamente.
O usuário conseguir cadastrar rendimentos e despesas.
O sistema apresentar o resumo financeiro mensal.
O usuário conseguir cadastrar investimentos.
O sistema conseguir registrar compras e vendas.
O sistema calcular preço médio.
O sistema calcular lucro ou prejuízo.
O sistema diferenciar resultados realizados e não realizados.
O sistema separar aportes e valorização.
O sistema apresentar a evolução da carteira.
O usuário conseguir cadastrar dividendos.
O sistema apresentar dividendos recebidos e previstos.
O dashboard consolidar as principais informações financeiras.
A aplicação funcionar adequadamente em computadores e celulares.
Os dados permanecerem armazenados localmente.
O usuário conseguir gerar um backup.
O usuário conseguir restaurar um backup válido.
O banco passar nas verificações de integridade.
11. Premissas e restrições
A aplicação suportará múltiplos usuários locais no mesmo banco SQLite, com autenticação, controle de papéis (admin e member) e isolamento estrito de dados por user_id.
Nenhuma senha, hash de senha ou chave secreta será versionada no repositório Git.
O sistema será executado localmente.
O SQLite será o banco principal.
JSON será utilizado para exportação, importação e backups portáveis.
Não haverá necessidade de infraestrutura em nuvem.
A aplicação será web e responsiva.
Não haverá integração com B3.
Não haverá integração com corretoras.
Não haverá módulo de Imposto de Renda.
Não haverá execução de operações financeiras.
As movimentações pessoais serão cadastradas manualmente.
As operações de investimentos serão cadastradas manualmente.
Os dividendos serão cadastrados manualmente no MVP.
Poderão ser utilizados provedores externos para cotações e informações de mercado.
O funcionamento essencial da aplicação não dependerá de APIs externas.
Os dados financeiros deverão possuir mecanismos de backup e restauração.
12. Pontos em aberto para a TechSpec
Execução da aplicação
Qual tecnologia será utilizada para executar a aplicação local?
A aplicação será executada em um servidor local acessado pelo navegador?
Como será feita a inicialização?
Como será feito o encerramento seguro?
Persistência
Onde ficará localizado o arquivo SQLite?
Como serão implementadas as migrações?
Qual será a estratégia de backup?
Como serão tratados arquivos corrompidos?
Como será realizada a restauração?
Interface
Qual será a estrutura de navegação?
Quais indicadores aparecerão no dashboard?
Quais gráficos serão disponibilizados?
Como será a adaptação para dispositivos móveis?
Motor financeiro
Qual metodologia será utilizada para calcular rentabilidade?
Como será calculado o preço médio?
Como serão tratados desdobramentos e bonificações?
Como serão diferenciados ganhos realizados e não realizados?
Como será calculado o patrimônio total sem duplicidade?
Dados externos
Qual provedor será utilizado para obter cotações?
Qual será a frequência de atualização?
Como serão tratados ativos sem cotação disponível?
Como será mantida a operação quando não houver internet?
13. Resultado esperado

Construir uma aplicação local, gratuita e responsiva que permita ao usuário acompanhar sua vida financeira e seus investimentos de maneira simples, visual e organizada.

O Aureon deverá funcionar como um ambiente central de controle financeiro, permitindo registrar movimentações, acompanhar patrimônio, visualizar o desempenho dos investimentos e monitorar dividendos recebidos e previstos.

Todos os dados deverão ser armazenados localmente, com mecanismos confiáveis de backup e restauração.

A principal experiência deverá ser a possibilidade de abrir a aplicação e compreender rapidamente sua situação financeira atual, a evolução do patrimônio e o desempenho da carteira de investimentos.

Este documento servirá como fonte principal para elaboração da TechSpec e posterior decomposição das funcionalidades em Tasks.