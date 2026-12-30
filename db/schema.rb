# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[7.1].define(version: 2026_12_30_172926) do
  create_table "orders", primary_key: "order_number", id: { type: :string, limit: 32 }, charset: "utf8mb4", collation: "utf8mb4_0900_ai_ci", force: :cascade do |t|
    t.string "customer_name"
    t.string "customer_phone", limit: 32
    t.string "scheduled_date", limit: 16
    t.string "scheduled_time", limit: 16
    t.string "address"
    t.string "garage_size"
    t.float "square_foot", limit: 53
    t.integer "require_sanding", default: 0, null: false
    t.binary "photos_house", size: :long
    t.string "photos_house_mime", limit: 64
    t.integer "epoxy_color_index"
    t.string "epoxy_color_name"
    t.string "epoxy_color_code"
    t.string "epoxy_color_status"
    t.string "epoxy_color_path"
    t.datetime "updated_at", precision: nil, default: -> { "CURRENT_TIMESTAMP" }, null: false
    t.text "text_note"
    t.decimal "estimate_total", precision: 10, scale: 2
    t.string "project_status", limit: 32, default: "pending", null: false
    t.json "assign_to_name"
    t.json "assign_to_phone_number"
  end

end
