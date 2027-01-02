require "test_helper"

class Api::OrdersControllerTest < ActionDispatch::IntegrationTest
  PNG_BYTES = "\x89PNG\r\n\x1A\nfake-image".b
  PNG_DATA_URL = "data:image/png;base64,#{Base64.strict_encode64(PNG_BYTES)}"

  setup do
    Order.delete_all
  end

  def order_params(overrides = {})
    {
      order_number: "2026100", customer_name: "Jane", customer_phone: "555-0100",
      scheduled_date: "2026-01-05", scheduled_time: "09:00", address: "12 Elm St, Houston, TX",
      garage_size: "2 car", square_foot: "400", require_sanding: true,
      epoxy_color_index: 3, epoxy_color_name: "Silver", epoxy_color_code: "S1",
      epoxy_color_status: "in stock", epoxy_color_path: "colors/silver.jpg"
    }.merge(overrides)
  end

  test "creates an order with typed fields" do
    post "/api/orders", params: order_params, as: :json

    assert_response :success
    body = response.parsed_body
    assert_equal "2026100", body["order_number"]
    assert_equal 400.0, body["square_foot"]
    assert_equal true, body["require_sanding"]
    assert_equal "", body["photos_house"]
  end

  test "posting an existing order number overwrites fields and keeps the photo unless cleared" do
    post "/api/orders", params: order_params(photos_house_data: PNG_DATA_URL), as: :json
    post "/api/orders", params: order_params(customer_name: "Joe"), as: :json

    assert_equal "Joe", Order.find("2026100").customer_name
    assert Order.find("2026100").photo?

    post "/api/orders", params: order_params(photos_house_data: ""), as: :json
    assert_not Order.find("2026100").photo?
  end

  test "stores the house photo and serves it with its mime type" do
    post "/api/orders", params: order_params(photos_house_data: PNG_DATA_URL), as: :json
    assert_match %r{\A/api/orders/2026100/photo\?v=}, response.parsed_body["photos_house"]

    get "/api/orders/2026100/photo"
    assert_response :success
    assert_equal "image/png", response.media_type
    assert_equal PNG_BYTES, response.body.b
  end

  test "rejects a non-image photo without saving the order" do
    post "/api/orders", params: order_params(photos_house_data: "data:text/plain;base64,aGk="), as: :json

    assert_response :bad_request
    assert_equal "bad image", response.parsed_body["error"]
    assert_nil Order.find_by(order_number: "2026100")
  end

  test "next order number starts at 2027001 and ignores other numbers" do
    Order.create!(order_number: "2026082")
    get "/api/next-order-number"
    assert_equal "2027001", response.parsed_body["order_number"]

    Order.create!(order_number: "2027001")
    Order.create!(order_number: "1")
    get "/api/next-order-number"
    assert_equal "2027002", response.parsed_body["order_number"]
  end

  test "searches address, customer name, phone and order number regardless of case" do
    post "/api/orders", params: order_params, as: :json
    post "/api/orders", params: order_params(order_number: "2026101", customer_name: "Bob", customer_phone: "555-0199",
                                             address: "400 Oak Ave"), as: :json

    { "ELM" => "2026100", "jane" => "2026100", "0199" => "2026101", "26101" => "2026101" }.each do |query, number|
      get "/api/orders", params: { q: query }
      assert_equal [number], response.parsed_body.map { |order| order["order_number"] }, query
    end
  end

  test "stores the note and estimate total, and keeps the status when it is not sent" do
    post "/api/orders", params: order_params(text_note: "Gate code 12", estimate_total: "4500.50"), as: :json
    assert_equal "Gate code 12", response.parsed_body["text_note"]
    assert_equal 4500.5, response.parsed_body["estimate_total"]
    assert_equal "pending", response.parsed_body["project_status"]

    Order.find("2026100").update!(project_status: "confirmed")
    post "/api/orders", params: order_params(estimate_total: ""), as: :json

    order = Order.find("2026100")
    assert_nil order.estimate_total
    assert_equal "Gate code 12", order.text_note
    assert_equal "confirmed", order.project_status
  end

  test "rejects an invalid estimate total or project status without saving" do
    [{ estimate_total: "abc" }, { estimate_total: "-1" }, { project_status: "done" }].each do |invalid|
      post "/api/orders", params: order_params(invalid), as: :json

      assert_response :bad_request, invalid.inspect
    end
    assert_nil Order.find_by(order_number: "2026100")
  end

  test "registers two people for a confirmed job and no more" do
    post "/api/orders", params: order_params(project_status: "confirmed"), as: :json

    post "/api/orders/2026100/registrations", params: { assign_to_name: "Al", assign_to_phone_number: "713-555-0001" }, as: :json
    assert_response :success

    post "/api/orders/2026100/registrations", params: { assign_to_name: "Al again", assign_to_phone_number: "(713) 555 0001" }, as: :json
    assert_response 422

    post "/api/orders/2026100/registrations", params: { assign_to_name: "Bo", assign_to_phone_number: "713-555-0002" }, as: :json
    assert_response :success

    post "/api/orders/2026100/registrations", params: { assign_to_name: "Cy", assign_to_phone_number: "713-555-0003" }, as: :json
    assert_response 422

    # Saving the order form must not drop the registrations.
    post "/api/orders", params: order_params(project_status: "confirmed"), as: :json
    assert_equal ["Al", "Bo"], response.parsed_body["assign_to_name"]
    assert_equal ["7135550001", "7135550002"], response.parsed_body["assign_to_phone_number"]
  end

  test "rejects registration for an unconfirmed job, without a name or without a 10-digit phone" do
    post "/api/orders", params: order_params, as: :json
    post "/api/orders/2026100/registrations", params: { assign_to_name: "Al", assign_to_phone_number: "713-555-0001" }, as: :json
    assert_response 422

    Order.find("2026100").update!(project_status: "confirmed")
    post "/api/orders/2026100/registrations", params: { assign_to_name: " ", assign_to_phone_number: "713-555-0001" }, as: :json
    assert_response 422
    post "/api/orders/2026100/registrations", params: { assign_to_name: "Al", assign_to_phone_number: "555-0001" }, as: :json
    assert_response 422

    assert_empty Order.find("2026100").crew
  end

  test "an order cannot be deleted, only voided" do
    post "/api/orders", params: order_params(project_status: "confirmed"), as: :json
    delete "/api/orders/2026100"
    assert_response :not_found
    assert_not Order.find("2026100").destroy

    post "/api/orders", params: order_params(project_status: "void"), as: :json
    assert_response :success
    assert_equal "void", Order.find("2026100").project_status
    assert_not Order.find("2026100").open_for_registration?
  end
end
