# Texora – Phase 2

### AI-Powered Demand Intelligence, Customer Portal & Conversational Assistant

Texora Phase 2 extends the capabilities of ERPNext by integrating Artificial Intelligence, Machine Learning, interactive dashboards and role-based conversational assistance into a textile business management system.

Built using the Frappe Framework and ERPNext, this phase focuses on intelligent decision-making, customer experience and secure access to business information.

---

## Key Features

### 1. AI-Powered Demand Forecasting Dashboard

The Demand Forecasting Dashboard helps business owners anticipate future product demand and make informed inventory and production planning decisions.

**Features:**

- Historical sales data extraction from ERPNext.
- Synthetic data generation for demonstration and model testing.
- Support for both Actual and Synthetic data sources.
- Data preprocessing and preparation for forecasting.
- Machine Learning-based demand prediction.
- Item-wise and daily demand forecasting.
- Interactive charts and demand visualization.
- Centralized storage of forecasting results.
- Data-driven inventory and production planning.

**Business Benefits:**

- Reduces the risk of overstocking and stock shortages.
- Supports proactive procurement and production planning.
- Improves inventory management.
- Enables data-driven business decisions.

---

### 2. Customer Dashboard

A dedicated customer portal that provides customers with a centralized view of their business transactions and account information without requiring access to the internal ERP system.

**Features:**

- Personalized customer dashboard.
- Key performance indicators and interactive visualizations.
- Quotation tracking.
- Sales Order tracking.
- Sales Invoice tracking.
- Shipment tracking.
- Customer account information.
- Integrated Nual AI assistant.
- Customized black-and-red user interface.
- Dedicated sidebar navigation.
- Read-only access to authorized customer information.

**Business Benefits:**

- Improves customer experience and transparency.
- Reduces dependency on customer support teams.
- Provides convenient access to transaction information.
- Enables customers to independently monitor their business activities.

---

### 3. Nual – AI-Powered Conversational Assistant

Nual is an intelligent conversational assistant integrated with Texora to enable natural language interaction with ERPNext business information.

Nual uses a locally hosted Large Language Model through Ollama, enabling conversational assistance without relying on an external LLM API.

The assistant provides two distinct experiences based on the authenticated user's role.

#### Nual for Business Owners

An internal AI assistant designed to help business owners and authorized users retrieve business information through natural language queries.

**Features:**

- Dedicated chatbot interface within the ERPNext Desk.
- Natural language-based business queries.
- Inventory-related information retrieval.
- Integration with ERPNext business data.
- Tool-based information retrieval.
- Permission-aware backend processing.
- Contextual conversational responses.

#### Nual for Customers

A customer-facing AI assistant integrated into the Texora Customer Portal.

**Features:**

- Floating chatbot interface.
- Personalized conversational assistance.
- Customer-specific information retrieval.
- Integration with the Customer Dashboard.
- Restricted access to authorized customer information.
- Customized black-and-red chatbot interface.
- Natural language interaction without requiring ERPNext Desk access.

---

## Role-Based Access Control (RBAC)

Texora implements role-based access control to ensure that users can access only the information and functionalities they are authorized to use.

| Functionality | Authorized Owner | Customer |
|---|---|---|
| Internal ERPNext Desk | Yes | No |
| Demand Forecasting Dashboard | Yes | No |
| Internal Business Information | Permission-Based | No |
| Customer Dashboard | Not Required | Yes |
| Own Transaction Information | Permission-Based | Yes |
| Internal Nual Assistant | Yes | No |
| Customer Nual Assistant | Not Required | Yes |
| Other Customers' Information | Permission-Based | No |

Access control is implemented through authenticated sessions, Frappe's permission framework, role-based validation and backend permission checks.

Customer-facing functionality is designed to restrict access to the authenticated customer's own information, preventing unauthorized access to internal business data.

---

## Technology Stack

| Technology | Purpose |
|---|---|
| Frappe Framework v16 | Application development framework |
| ERPNext v16 | Enterprise resource planning |
| Python | Backend development |
| JavaScript | Client-side functionality |
| HTML & CSS | User interface development |
| Machine Learning | Demand forecasting |
| Ollama | Local LLM inference |
| Qwen3 1.7B | Conversational AI model |
| MariaDB | Database management |
| Redis | Caching and background services |
| Git & GitHub | Version control |

---

## System Architecture

```text
                    Texora Phase 2
                          |
          +---------------+---------------+
          |                               |
    Business Owner                     Customer
          |                               |
     ERPNext Desk                  Customer Portal
          |                               |
    +-----+------+                 +------+------+
    |            |                 |             |
  Demand       Nual             Customer       Nual
 Forecasting   Owner            Dashboard      Customer
    |            |                 |             |
    +------------+-----------------+-------------+
                          |
              Role-Based Access Control
                          |
                 Frappe / ERPNext API
                          |
                   Business Database
```

---

## Project Objectives

- Integrate Artificial Intelligence into traditional ERP workflows.
- Enable intelligent demand forecasting for textile businesses.
- Improve customer engagement through a personalized portal.
- Simplify business information retrieval using conversational AI.
- Maintain secure and role-specific access to enterprise information.
- Support intelligent and data-driven business operations.

---

*Texora Phase 2 — Transforming traditional textile ERP operations into an intelligent, connected and customer-centric business ecosystem.*
