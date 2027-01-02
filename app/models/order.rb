class Order < ApplicationRecord
  # Form fields accepted from the client. order_number and the house photo are handled separately.
  FIELDS = %w[
    customer_name customer_phone scheduled_date scheduled_time address
    garage_size square_foot require_sanding
    epoxy_color_index epoxy_color_name epoxy_color_code epoxy_color_status epoxy_color_path
    text_note estimate_total project_status
  ].freeze

  PROJECT_STATUSES = ["pending", "estimate sent", "confirmed", "invoiced", "paid complete", "void"].freeze
  CREW_SIZE = 2

  PHOTO_DATA_URL = %r{\Adata:(image/[\w.+-]+);base64,(.+)\z}m
  ORDER_NUMBER_FORMAT = /\A2027\d+\z/
  FIRST_ORDER_NUMBER = 2027001

  self.primary_key = "order_number"

  # Orders are permanent records: they are voided, never deleted.
  before_destroy { throw :abort }

  validates :project_status, inclusion: { in: PROJECT_STATUSES }
  # The upper bound is what the decimal(10, 2) column can hold.
  validates :estimate_total, numericality: { greater_than_or_equal_to: 0, less_than: 100_000_000 }, allow_nil: true

  # scheduled_date is stored as mm/dd/yyyy text.
  scope :scheduled_in, ->(year) { where("scheduled_date LIKE ?", "%/#{year.to_i}") }
  # Every other order, including those without a date.
  scope :not_scheduled_in, ->(year) { where("scheduled_date IS NULL OR scheduled_date NOT LIKE ?", "%/#{year.to_i}") }

  # Numbers of the orders on the earliest scheduled date from +today+ on, ignoring finished and void ones.
  def self.next_job_numbers(today)
    upcoming = where.not(project_status: ["paid complete", "void"]).pluck(:order_number, :scheduled_date).filter_map do |number, text|
      month, day, year = text.to_s.match(%r{\A(\d{1,2})/(\d{1,2})/(\d{4})\z})&.captures&.map(&:to_i)
      next unless year && Date.valid_date?(year, month, day)

      date = Date.new(year, month, day)
      [date, number] if date >= today
    end
    next_date = upcoming.map(&:first).min

    upcoming.filter_map { |date, number| number if date == next_date }
  end

  SEARCH_COLUMNS = %w[address customer_name customer_phone order_number].freeze

  # MySQL's LIKE already treats backslash as the escape character, which sanitize_sql_like relies on.
  scope :matching, ->(query) {
    conditions = SEARCH_COLUMNS.map { |column| "LOWER(#{column}) LIKE :pattern" }.join(" OR ")
    where(conditions, pattern: "%#{sanitize_sql_like(query.downcase)}%")
  }

  def self.next_order_number
    numbers = pluck(:order_number).grep(ORDER_NUMBER_FORMAT).map(&:to_i)
    numbers.empty? ? FIRST_ORDER_NUMBER : numbers.max + 1
  end

  def require_sanding?
    require_sanding.to_i == 1
  end

  def photo?
    photos_house.present?
  end

  # assign_to_name and assign_to_phone_number are parallel lists with one entry per registered person.
  def crew
    Array(assign_to_name).zip(Array(assign_to_phone_number))
  end

  def open_for_registration?
    project_status == "confirmed" && crew.size < CREW_SIZE
  end

  # Adds one person to the job. Returns false and sets errors when that isn't possible.
  # The phone number is stored as its 10 digits, whatever punctuation it was typed with.
  def register(name, phone)
    name = name.to_s.strip
    phone = phone.to_s.delete("^0-9").sub(/\A1(?=\d{10}\z)/, "")

    # The row lock stops two people from taking the last spot at the same time.
    with_lock do
      problem = registration_problem(name, phone)
      if problem
        errors.add(:base, problem)
        false
      else
        update(assign_to_name: crew.map(&:first) + [name], assign_to_phone_number: crew.map(&:last) + [phone])
      end
    end
  end

  # The order as the JSON API and the order pages expose it. photo_url is used only when a photo is stored.
  def api_attributes(photo_url:)
    attributes.except("photos_house", "photos_house_mime").merge(
      "updated_at" => updated_at.utc.strftime("%Y-%m-%d %H:%M:%S"),
      "require_sanding" => require_sanding?,
      "estimate_total" => estimate_total&.to_f,
      "assign_to_name" => Array(assign_to_name),
      "assign_to_phone_number" => Array(assign_to_phone_number),
      "photos_house" => photo? ? photo_url : ""
    )
  end

  private

  def registration_problem(name, phone)
    return "Name and a 10-digit phone number are required" if name.empty? || phone.length != 10
    return "Name is too long" if name.length > 100
    return "Only confirmed jobs take registrations" unless project_status == "confirmed"
    return "This job already has #{CREW_SIZE} people" if crew.size >= CREW_SIZE

    "That phone number is already registered for this job" if Array(assign_to_phone_number).include?(phone)
  end
end
