module OrdersHelper
  # "7135550001" -> "(713)-555-0001". Anything that isn't 10 digits is shown as stored.
  def format_phone(phone)
    phone.to_s.sub(/\A(\d{3})(\d{3})(\d{4})\z/, '(\1)-\2-\3')
  end
end
