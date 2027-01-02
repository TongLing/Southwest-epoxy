class OrdersController < ApplicationController
  layout "orders"

  def index
    @orders = Order.scheduled_in(2027).order(order_number: :desc)
    @past_orders = Order.not_scheduled_in(2027).order(order_number: :desc) if params[:past]
    # The business runs on Texas time; the server clock is UTC.
    @next_job_numbers = Order.next_job_numbers(Time.now.in_time_zone("America/Chicago").to_date)
  end

  def new
    @next_order_number = Order.next_order_number.to_s
  end

  def edit
    load_order_data
  end

  def show
    load_order_data
  end

  def search; end

  # Changes only the project status, from the drop-down on the show page.
  def update
    order = Order.find(params[:order_number])

    if order.update(project_status: params[:project_status])
      redirect_to order_path(order.order_number), status: :see_other
    else
      head 422
    end
  end

  private

  def load_order_data
    @order = Order.find(params[:order_number])
    @order_data = @order.api_attributes(photo_url: api_order_photo_path(@order.order_number, v: @order.updated_at.to_i))
    
  end
end
