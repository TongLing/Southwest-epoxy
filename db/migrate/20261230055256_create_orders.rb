# Mirrors the `orders` table in Epoxy-orders/orders.db (see Epoxy-orders/server.py init()).
class CreateOrders < ActiveRecord::Migration[7.1]
  def change
    create_table :orders, id: false do |t|
      t.string :order_number, limit: 32, null: false, primary_key: true
      t.string :customer_name
      t.string :customer_phone, limit: 32
      t.string :scheduled_date, limit: 16
      t.string :scheduled_time, limit: 16
      t.string :address
      t.string :garage_size
      t.column :square_foot, :double
      t.integer :require_sanding, null: false, default: 0
      t.binary :photos_house, limit: 16.megabytes
      t.string :photos_house_mime, limit: 64
      t.integer :epoxy_color_index
      t.string :epoxy_color_name
      t.string :epoxy_color_code
      t.string :epoxy_color_status
      t.string :epoxy_color_path
      t.datetime :updated_at, precision: 0, null: false, default: -> { "CURRENT_TIMESTAMP" }
    end
  end
end
