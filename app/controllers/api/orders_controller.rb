module Api
  class OrdersController < ActionController::API
    class InvalidOrder < StandardError; end

    rescue_from InvalidOrder, ActiveRecord::RecordInvalid do |error|
      render json: { error: error.message }, status: :bad_request
    end

    # GET /api/orders            all orders, or ?q= to match address, customer name, phone or order number
    def index
      orders = Order.order(:order_number)
      orders = orders.matching(params[:q].to_s.strip) if params[:q].present?
      render json: orders.map { |order| order_json(order) }
    end

    def show
      order = find_order
      return render_not_found unless order

      render json: order_json(order)
    end

    # POST /api/orders  creates the order, or overwrites it when the number already exists
    def create
      number = params[:order_number].to_s.strip
      raise InvalidOrder, "order_number required" if number.empty?

      order = Order.find_or_initialize_by(order_number: number)
      order.assign_attributes(order_attributes)
      apply_photo!(order)
      order.save!

      render json: order_json(order)
    end

    # POST /api/orders/:order_number/registrations  adds one person to a confirmed job
    def register
      order = find_order
      return render_not_found unless order

      if order.register(params[:assign_to_name], params[:assign_to_phone_number])
        render json: order_json(order)
      else
        render json: { error: order.errors.full_messages.to_sentence }, status: 422
      end
    end

    def destroy
      Order.where(order_number: params[:order_number]).delete_all
      render json: { ok: true }
    end

    def next_number
      render json: { order_number: Order.next_order_number.to_s }
    end

    def photo
      order = find_order
      return render_not_found unless order&.photo?

      send_data order.photos_house,
                type: order.photos_house_mime.presence || "image/jpeg",
                disposition: "inline"
    end

    private

    def find_order
      Order.find_by(order_number: params[:order_number])
    end

    def render_not_found
      render json: { error: "Order not found" }, status: :not_found
    end

    def order_attributes
      attributes = params.slice(*Order::FIELDS).permit(*Order::FIELDS).to_h
      attributes["require_sanding"] = ActiveModel::Type::Boolean.new.cast(attributes["require_sanding"]) ? 1 : 0
      attributes["square_foot"] = parse_number(attributes, "square_foot")
      attributes["estimate_total"] = parse_number(attributes, "estimate_total") if attributes.key?("estimate_total")
      attributes
    end

    def parse_number(attributes, name)
      value = attributes[name]
      return nil if value.blank?

      Float(value)
    rescue ArgumentError, TypeError
      raise InvalidOrder, "#{name} must be a number"
    end

    # nil leaves the stored photo untouched, "" removes it, a data URL replaces it.
    def apply_photo!(order)
      data = params[:photos_house_data]
      return if data.nil?

      if data.empty?
        order.photos_house = nil
        order.photos_house_mime = nil
        return
      end

      match = Order::PHOTO_DATA_URL.match(data)
      raise InvalidOrder, "bad image" unless match

      order.photos_house = Base64.decode64(match[2])
      order.photos_house_mime = match[1]
    end

    def order_json(order)
      order.api_attributes(photo_url: api_order_photo_path(order.order_number, v: order.updated_at.to_i))
    end
  end
end
