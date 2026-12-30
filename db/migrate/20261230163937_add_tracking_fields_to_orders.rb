class AddTrackingFieldsToOrders < ActiveRecord::Migration[7.1]
  def change
    add_column :orders, :text_note, :text
    add_column :orders, :estimate_total, :decimal, precision: 10, scale: 2
    add_column :orders, :project_status, :string, limit: 32, null: false, default: "pending"
  end
end
