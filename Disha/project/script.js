class CovidDashboard {
    constructor() {
        this.data = [];
        this.processedData = [];
        this.selectedCountries = new Set();
        this.charts = {};
        this.init();
    }

    /**
     * Initialize the dashboard with event listeners and default data
     */
    init() {
        this.setupEventListeners();
        this.loadSampleData();
        this.initializeCountrySelector();
    }

    /**
     * Set up all event listeners for user interactions
     */
    setupEventListeners() {
        const csvFile = document.getElementById('csvFile');
        const refreshBtn = document.getElementById('refreshData');
        const countryHeader = document.getElementById('countrySelectHeader');

        csvFile.addEventListener('change', (e) => this.handleFileUpload(e));
        refreshBtn.addEventListener('click', () => this.refreshDashboard());
        countryHeader.addEventListener('click', () => this.toggleCountrySelector());

        // Close dropdown when clicking outside
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.multi-select-container')) {
                this.closeCountrySelector();
            }
        });
    }

    /**
     * Handle CSV file upload and parsing
     * @param {Event} event - File input change event
     */
    async handleFileUpload(event) {
        const file = event.target.files[0];
        if (!file) return;

        if (!file.name.toLowerCase().endsWith('.csv')) {
            this.showError('Please upload a CSV file');
            return;
        }

        this.showLoading(true);

        try {
            const text = await file.text();
            this.data = this.parseCSV(text);
            
            if (this.validateData(this.data)) {
                this.processData();
                this.updateCountrySelector();
                this.updateDateInputs();
                this.updateDashboard();
                this.showFileInfo(file.name, this.data.length);
            } else {
                this.showError('Invalid data format. Please ensure CSV has columns: Date, Country, New Cases, Deaths, Recovered');
            }
        } catch (error) {
            this.showError(`Error reading file: ${error.message}`);
        } finally {
            this.showLoading(false);
        }
    }

    /**
     * Parse CSV text into array of objects
     * @param {string} text - CSV file content
     * @returns {Array} Parsed data array
     */
    parseCSV(text) {
        const lines = text.trim().split('\n');
        const headers = lines[0].split(',').map(h => h.trim().replace(/"/g, ''));
        const data = [];

        for (let i = 1; i < lines.length; i++) {
            const values = this.parseCSVLine(lines[i]);
            if (values.length === headers.length) {
                const row = {};
                headers.forEach((header, index) => {
                    row[header] = values[index];
                });
                data.push(row);
            }
        }

        return data;
    }

    /**
     * Parse a single CSV line handling quoted values
     * @param {string} line - CSV line
     * @returns {Array} Parsed values
     */
    parseCSVLine(line) {
        const values = [];
        let current = '';
        let inQuotes = false;

        for (let i = 0; i < line.length; i++) {
            const char = line[i];
            
            if (char === '"') {
                inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
                values.push(current.trim());
                current = '';
            } else {
                current += char;
            }
        }
        
        values.push(current.trim());
        return values;
    }

    /**
     * Validate data structure and required columns
     * @param {Array} data - Data to validate
     * @returns {boolean} Validation result
     */
    validateData(data) {
        if (!data || data.length === 0) return false;
        
        const requiredColumns = ['Date', 'Country', 'New Cases', 'Deaths', 'Recovered'];
        const headers = Object.keys(data[0]);
        
        return requiredColumns.every(col => headers.includes(col));
    }

    /**
     * Clean and process raw data
     */
    processData() {
        this.processedData = this.data.map(row => {
            return {
                date: this.parseDate(row.Date),
                country: row.Country.trim(),
                newCases: this.parseNumber(row['New Cases']),
                deaths: this.parseNumber(row.Deaths),
                recovered: this.parseNumber(row.Recovered)
            };
        }).filter(row => row.date && row.country && !isNaN(row.newCases));

        // Sort by date
        this.processedData.sort((a, b) => a.date - b.date);
        
        // Fill missing values
        this.fillMissingValues();
    }

    /**
     * Parse date string to Date object
     * @param {string} dateStr - Date string
     * @returns {Date|null} Parsed date or null
     */
    parseDate(dateStr) {
        const date = new Date(dateStr);
        return isNaN(date.getTime()) ? null : date;
    }

    /**
     * Parse number from string, handling various formats
     * @param {string} numStr - Number string
     * @returns {number} Parsed number
     */
    parseNumber(numStr) {
        if (!numStr) return 0;
        const cleaned = numStr.toString().replace(/[^0-9.-]/g, '');
        const num = parseFloat(cleaned);
        return isNaN(num) ? 0 : Math.max(0, num);
    }

    /**
     * Fill missing values using forward fill and interpolation
     */
    fillMissingValues() {
        const countries = [...new Set(this.processedData.map(row => row.country))];
        
        countries.forEach(country => {
            let countryData = this.processedData.filter(row => row.country === country);
            
            // Forward fill missing values
            for (let i = 1; i < countryData.length; i++) {
                ['newCases', 'deaths', 'recovered'].forEach(field => {
                    if (!countryData[i][field] || countryData[i][field] === 0) {
                        countryData[i][field] = countryData[i-1][field] || 0;
                    }
                });
            }
        });
    }

    /**
     * Update country selector with available countries
     */
    updateCountrySelector() {
        const countries = [...new Set(this.processedData.map(row => row.country))].sort();
        const optionsContainer = document.getElementById('countryOptions');
        
        optionsContainer.innerHTML = '';
        
        countries.forEach(country => {
            const option = document.createElement('div');
            option.className = 'country-option';
            option.innerHTML = `
                <input type="checkbox" id="country-${country}" value="${country}" checked>
                <label for="country-${country}">${country}</label>
            `;
            
            const checkbox = option.querySelector('input');
            checkbox.addEventListener('change', () => this.handleCountrySelection());
            
            optionsContainer.appendChild(option);
            this.selectedCountries.add(country);
        });
        
        this.updateCountryHeaderText();
    }

    /**
     * Initialize country selector
     */
    initializeCountrySelector() {
        const optionsContainer = document.getElementById('countryOptions');
        optionsContainer.innerHTML = '<div class="country-option">No data loaded</div>';
    }

    /**
     * Handle country selection changes
     */
    handleCountrySelection() {
        const checkboxes = document.querySelectorAll('#countryOptions input[type="checkbox"]');
        this.selectedCountries.clear();
        
        checkboxes.forEach(checkbox => {
            if (checkbox.checked) {
                this.selectedCountries.add(checkbox.value);
            }
        });
        
        this.updateCountryHeaderText();
    }

    /**
     * Update country selector header text
     */
    updateCountryHeaderText() {
        const header = document.getElementById('countrySelectHeader');
        const span = header.querySelector('span');
        
        if (this.selectedCountries.size === 0) {
            span.textContent = 'No countries selected';
        } else if (this.selectedCountries.size === 1) {
            span.textContent = [...this.selectedCountries][0];
        } else {
            span.textContent = `${this.selectedCountries.size} countries selected`;
        }
    }

    /**
     * Toggle country selector dropdown
     */
    toggleCountrySelector() {
        const header = document.getElementById('countrySelectHeader');
        const options = document.getElementById('countryOptions');
        
        header.classList.toggle('active');
        options.classList.toggle('show');
    }

    /**
     * Close country selector dropdown
     */
    closeCountrySelector() {
        const header = document.getElementById('countrySelectHeader');
        const options = document.getElementById('countryOptions');
        
        header.classList.remove('active');
        options.classList.remove('show');
    }

    /**
     * Update date input fields with data range
     */
    updateDateInputs() {
        if (this.processedData.length === 0) return;
        
        const dates = this.processedData.map(row => row.date);
        const minDate = new Date(Math.min(...dates));
        const maxDate = new Date(Math.max(...dates));
        
        const startInput = document.getElementById('startDate');
        const endInput = document.getElementById('endDate');
        
        startInput.value = minDate.toISOString().split('T')[0];
        endInput.value = maxDate.toISOString().split('T')[0];
        startInput.min = minDate.toISOString().split('T')[0];
        startInput.max = maxDate.toISOString().split('T')[0];
        endInput.min = minDate.toISOString().split('T')[0];
        endInput.max = maxDate.toISOString().split('T')[0];
    }

    /**
     * Get filtered data based on current selections
     * @returns {Array} Filtered data
     */
    getFilteredData() {
        let filtered = this.processedData;
        
        // Filter by selected countries
        if (this.selectedCountries.size > 0) {
            filtered = filtered.filter(row => this.selectedCountries.has(row.country));
        }
        
        // Filter by date range
        const startDate = document.getElementById('startDate').value;
        const endDate = document.getElementById('endDate').value;
        
        if (startDate) {
            const start = new Date(startDate);
            filtered = filtered.filter(row => row.date >= start);
        }
        
        if (endDate) {
            const end = new Date(endDate);
            end.setHours(23, 59, 59, 999); // Include the entire end date
            filtered = filtered.filter(row => row.date <= end);
        }
        
        return filtered;
    }

    /**
     * Update all dashboard components
     */
    updateDashboard() {
        this.updateStatistics();
        this.updateCharts();
    }

    /**
     * Update statistics panel
     */
    updateStatistics() {
        const data = this.getFilteredData();
        
        const totalCases = data.reduce((sum, row) => sum + row.newCases, 0);
        const totalDeaths = data.reduce((sum, row) => sum + row.deaths, 0);
        const totalRecovered = data.reduce((sum, row) => sum + row.recovered, 0);
        const recoveryRate = totalCases > 0 ? ((totalRecovered / totalCases) * 100).toFixed(1) + '%' : '0%';
        
        document.getElementById('totalCases').textContent = this.formatNumber(totalCases);
        document.getElementById('totalDeaths').textContent = this.formatNumber(totalDeaths);
        document.getElementById('totalRecovered').textContent = this.formatNumber(totalRecovered);
        document.getElementById('recoveryRate').textContent = recoveryRate;
    }

    /**
     * Format number with thousands separators
     * @param {number} num - Number to format
     * @returns {string} Formatted number
     */
    formatNumber(num) {
        return num.toLocaleString();
    }

    /**
     * Update all charts
     */
    updateCharts() {
        this.updateLineChart();
        this.updateBarChart();
        this.updatePieChart();
    }

    /**
     * Update line chart showing daily cases over time
     */
    updateLineChart() {
        const data = this.getFilteredData();
        const dailyData = this.aggregateDataByDate(data);
        
        const ctx = document.getElementById('lineChart').getContext('2d');
        
        if (this.charts.line) {
            this.charts.line.destroy();
        }
        
        this.charts.line = new Chart(ctx, {
            type: 'line',
            data: {
                labels: dailyData.map(d => d.date.toLocaleDateString()),
                datasets: [{
                    label: 'Daily New Cases',
                    data: dailyData.map(d => d.cases),
                    borderColor: '#3498db',
                    backgroundColor: 'rgba(52, 152, 219, 0.1)',
                    borderWidth: 2,
                    fill: true,
                    tension: 0.4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            callback: function(value) {
                                return value.toLocaleString();
                            }
                        }
                    }
                },
                plugins: {
                    legend: {
                        display: true,
                        position: 'top'
                    }
                }
            }
        });
    }

    /**
     * Update bar chart showing total cases by country
     */
    updateBarChart() {
        const data = this.getFilteredData();
        const countryData = this.aggregateDataByCountry(data);
        const topCountries = countryData.slice(0, 15);
        
        const ctx = document.getElementById('barChart').getContext('2d');
        
        if (this.charts.bar) {
            this.charts.bar.destroy();
        }
        
        this.charts.bar = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: topCountries.map(d => d.country),
                datasets: [{
                    label: 'Total Cases',
                    data: topCountries.map(d => d.cases),
                    backgroundColor: [
                        '#3498db', '#e74c3c', '#27ae60', '#f39c12', '#9b59b6',
                        '#1abc9c', '#34495e', '#e67e22', '#2ecc71', '#8e44ad',
                        '#16a085', '#2c3e50', '#f1c40f', '#d35400', '#7f8c8d'
                    ],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            callback: function(value) {
                                return value.toLocaleString();
                            }
                        }
                    }
                },
                plugins: {
                    legend: {
                        display: false
                    }
                }
            }
        });
    }

    /**
     * Update pie chart showing recovery vs death rates
     */
    updatePieChart() {
        const data = this.getFilteredData();
        
        const totalCases = data.reduce((sum, row) => sum + row.newCases, 0);
        const totalDeaths = data.reduce((sum, row) => sum + row.deaths, 0);
        const totalRecovered = data.reduce((sum, row) => sum + row.recovered, 0);
        const active = Math.max(0, totalCases - totalDeaths - totalRecovered);
        
        const ctx = document.getElementById('pieChart').getContext('2d');
        
        if (this.charts.pie) {
            this.charts.pie.destroy();
        }
        
        this.charts.pie = new Chart(ctx, {
            type: 'pie',
            data: {
                labels: ['Recovered', 'Deaths', 'Active'],
                datasets: [{
                    data: [totalRecovered, totalDeaths, active],
                    backgroundColor: ['#27ae60', '#e74c3c', '#f39c12'],
                    borderWidth: 2,
                    borderColor: '#fff'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom'
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                const total = context.dataset.data.reduce((a, b) => a + b, 0);
                                const percentage = ((context.parsed / total) * 100).toFixed(1);
                                return `${context.label}: ${context.parsed.toLocaleString()} (${percentage}%)`;
                            }
                        }
                    }
                }
            }
        });
    }

    /**
     * Aggregate data by date
     * @param {Array} data - Data to aggregate
     * @returns {Array} Aggregated data
     */
    aggregateDataByDate(data) {
        const dateMap = new Map();
        
        data.forEach(row => {
            const dateStr = row.date.toDateString();
            if (!dateMap.has(dateStr)) {
                dateMap.set(dateStr, { date: row.date, cases: 0 });
            }
            dateMap.get(dateStr).cases += row.newCases;
        });
        
        return Array.from(dateMap.values()).sort((a, b) => a.date - b.date);
    }

    /**
     * Aggregate data by country
     * @param {Array} data - Data to aggregate
     * @returns {Array} Aggregated data sorted by cases
     */
    aggregateDataByCountry(data) {
        const countryMap = new Map();
        
        data.forEach(row => {
            if (!countryMap.has(row.country)) {
                countryMap.set(row.country, { country: row.country, cases: 0 });
            }
            countryMap.get(row.country).cases += row.newCases;
        });
        
        return Array.from(countryMap.values()).sort((a, b) => b.cases - a.cases);
    }

    /**
     * Refresh dashboard with current settings
     */
    refreshDashboard() {
        if (this.processedData.length === 0) {
            this.showError('Please upload a CSV file first');
            return;
        }
        
        this.showLoading(true);
        
        setTimeout(() => {
            this.updateDashboard();
            this.showLoading(false);
        }, 500);
    }

    /**
     * Show/hide loading overlay
     * @param {boolean} show - Whether to show loading
     */
    showLoading(show) {
        const overlay = document.getElementById('loadingOverlay');
        if (show) {
            overlay.classList.add('show');
        } else {
            overlay.classList.remove('show');
        }
    }

    /**
     * Show error message
     * @param {string} message - Error message
     */
    showError(message) {
        const errorDiv = document.getElementById('errorMessage');
        errorDiv.textContent = message;
        errorDiv.classList.add('show');
        
        setTimeout(() => {
            errorDiv.classList.remove('show');
        }, 5000);
    }

    /**
     * Show file upload information
     * @param {string} filename - Uploaded filename
     * @param {number} rowCount - Number of data rows
     */
    showFileInfo(filename, rowCount) {
        const fileInfo = document.getElementById('fileInfo');
        fileInfo.textContent = `✓ Loaded ${filename} (${rowCount} records)`;
    }

    /**
     * Load sample data for demonstration
     */
    loadSampleData() {
        const sampleData = this.generateSampleData();
        this.data = this.parseCSVFromArray(sampleData);
        this.processData();
        this.updateCountrySelector();
        this.updateDateInputs();
        this.updateDashboard();
        
        document.getElementById('fileInfo').textContent = '✓ Sample data loaded (500 records)';
    }

    /**
     * Generate sample COVID-19 data
     * @returns {Array} Sample data array
     */
    generateSampleData() {
        const countries = ['United States', 'India', 'Brazil', 'Russia', 'France', 'Turkey', 'Iran', 'Germany', 'United Kingdom', 'Italy'];
        const data = [];
        const startDate = new Date('2020-03-01');
        const endDate = new Date('2021-12-31');
        
        // Add header
        data.push(['Date', 'Country', 'New Cases', 'Deaths', 'Recovered']);
        
        countries.forEach(country => {
            let currentDate = new Date(startDate);
            let totalCases = 0;
            
            while (currentDate <= endDate) {
                const newCases = Math.floor(Math.random() * 50000) + 100;
                const deaths = Math.floor(newCases * (Math.random() * 0.05 + 0.01));
                const recovered = Math.floor(newCases * (Math.random() * 0.3 + 0.7));
                
                totalCases += newCases;
                
                data.push([
                    currentDate.toISOString().split('T')[0],
                    country,
                    newCases.toString(),
                    deaths.toString(),
                    recovered.toString()
                ]);
                
                currentDate.setDate(currentDate.getDate() + Math.floor(Math.random() * 7) + 1);
            }
        });
        
        return data;
    }

    /**
     * Parse CSV from array format
     * @param {Array} dataArray - Array of arrays representing CSV
     * @returns {Array} Parsed data objects
     */
    parseCSVFromArray(dataArray) {
        const headers = dataArray[0];
        const data = [];
        
        for (let i = 1; i < dataArray.length; i++) {
            const row = {};
            headers.forEach((header, index) => {
                row[header] = dataArray[i][index];
            });
            data.push(row);
        }
        
        return data;
    }
}

// Initialize dashboard when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new CovidDashboard();
});