class AddAssigneesToOrders < ActiveRecord::Migration[7.1]
  def change
    add_column :orders, :assign_to_name, :json
    add_column :orders, :assign_to_phone_number, :json
  end
end
