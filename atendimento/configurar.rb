# Executado a cada subida: cria o que falta e reaplica os valores do .env ao robô.
ActiveRecord::Base.transaction do
  conta = Account.first || Account.create!(name: 'AdminLab', locale: 'pt_BR')

  usuario = User.find_or_initialize_by(email: ENV.fetch('ADMIN_EMAIL'))
  if usuario.new_record?
    usuario.assign_attributes(name: 'Administrador', password: ENV.fetch('ADMIN_SENHA'), type: 'SuperAdmin')
    usuario.skip_confirmation!
    usuario.save!
  end
  AccountUser.find_or_create_by!(account: conta, user: usuario) { |v| v.role = :administrator }

  if ENV['SITE_TESTE'].present?
    canal = Channel::WebWidget.find_by(website_token: 'adminlab-teste')
    canal ||= Channel::WebWidget.create!(account: conta, website_url: ENV.fetch('SITE_TESTE'), website_token: 'adminlab-teste',
                                         welcome_title: 'Olá!', welcome_tagline: 'Fale com a gente.')
    caixa = Inbox.find_by(channel: canal) || Inbox.create!(channel: canal, account: conta, name: 'Chat de teste', enable_email_collect: false)
    InboxMember.find_or_create_by!(user: usuario, inbox: caixa)
  end

  robo = AgentBot.find_or_initialize_by(account: conta, name: 'Robô AdminLab')
  robo.update!(outgoing_url: 'http://robo:3000/webhook', secret: ENV.fetch('ROBO_SEGREDO'))
  robo.access_token.update!(token: ENV.fetch('ROBO_TOKEN'))
  AgentBotInbox.find_or_create_by!(inbox: caixa) { |v| v.agent_bot = robo } if caixa
end
Redis::Alfred.delete(Redis::Alfred::CHATWOOT_INSTALLATION_ONBOARDING)
puts 'Atendimento configurado.'
