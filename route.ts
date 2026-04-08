import { NextRequest } from "next/server";
import res from "@/app/api/middleware";
import { auth } from "@/lib/auth/auth";
import pgConfig from "@/lib/pgConfig/pgConfig";

export async function getBudgetVsActuals(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const orgid = searchParams.get("orgid");
        const peid = searchParams.get("peid");
        const fromDate = searchParams.get("fromDate");
        const toDate = searchParams.get("toDate");

        // Equivalent of req.session parsing securely
        const session = await auth.api.getSession({
            headers: req.headers,
        });

        if (!session) {
            return res.sendWarning("Unauthorized access!", "Unauthorized", 401);
        }

        let QUERY = `WITH MyParameterTable AS (
                  SELECT
                        'OM0000000001' AS OrgID,
                        ''::text AS MyPEID,
                        '${fromDate === "null" || fromDate === "undefined" || !fromDate ? "" : fromDate}'::text AS fromdate,
                        '${toDate === "null" || toDate === "undefined" || !toDate ? "" : toDate}'::text AS todate
                ),
                   -- Vendor Master
                All_VM AS (
                    SELECT
                        vp.vendorid,
                        vp.vendorname
                    FROM Active_vp vp
                    JOIN MyParameterTable mpt
                      ON vp.organizationid = mpt.OrgID
                ),

                -- Planning Elements
                all_PE AS (
                    SELECT
                        pe.sno AS sno_PEITEM,
                        pe.planningelementid AS planningelementid_PEITEM,
                        pe.planningelementname AS planningelementname_PEITEM,
                        pe.subplanningelementid AS subplanningelementid_PEITEM,
                        pe.subplanningelementname AS subplanningelementname_PEITEM,
                        pe.level1 AS level1_PEITEM,
                        pe.unit AS unit_PEITEM,
                        pe.qty AS qty_PEITEM,
                        pe.rate AS rate_PEITEM,
                        pe.amountinlocalcurrency AS amountinlocalcurrency_PEITEM,
                        pe.itemid AS itemid_PEITEM,
                        pe.itemdescription AS itemdescription_PEITEM,
                        pe.costcentre AS costcentre_PEITEM,       
                        pe.basevalue AS basevalue_PEITEM
                    FROM active_pe pe
                    JOIN MyParameterTable mpt
                      ON pe.organizationid = mpt.OrgID
                    WHERE pe.transactiontype = 'PlanningElement'  
                      AND (
                          NULLIF(mpt.MyPEID, '') IS NULL
                          OR pe.planningelementid = mpt.MyPEID    
                      )
                ),

                -- PO Header (NO orgid join here)
                all_POHead AS (
                    SELECT DISTINCT
                        bh.linkref1,
                        bh.linkref,
                        bh.documentnumber,
                        bh.documentdate,
                        bh.documenttype,
                        bh.localcurrency,
                        bh.receiveraccount,
                        bh.receivername,
                        vm.vendorname
                    FROM active_bt3h bh
                    LEFT JOIN All_VM vm
                      ON bh.receiveraccount = vm.vendorid
                    WHERE bh.documenttype = 'PurchaseOrder'       
                ),

                -- PO Items (orgid filtered here)
                all_POItems AS (
                    SELECT
                        bh.linkref1 AS pedesc_POITEM,
                        bh.linkref AS peid_POITEM,
                        bi.documentnumber AS documentnumber_POITEM,
                        bh.documentdate AS documentdate_POITEM,   
                        bh.receiveraccount AS receiveraccount_POITEM,
                        bh.vendorname AS vendorname_POITEM,       
                        bi.itemid AS itemid_POITEM,
                        bi.itemname AS itemname_POITEM,
                        bi.itemdescription AS itemdescription_POITEM,
                        bi.unit AS unit_POITEM,
                        bi.qty AS qty_POITEM,
                        bi.rate AS rate_POITEM,
                        bi.basevalue AS basevalue_POITEM,
                        bi.taxvalue AS taxvalue_POITEM,
                        bi.amountinlocalcurrency AS amountinlocalcurrency_POITEM,
                        bi.documentvalue AS documentvalue_POITEM, 
                        bh.localcurrency AS localcurrency_POITEM, 
                        bi.linkref AS linkref_POITEM,
                        bi.linkref1 AS linkref1_POITEM,
                        bh.documenttype AS documenttype_POITEM,   
                        bi.costallocationmethod AS costallocationmethod_POITEM
                    FROM active_bt3i bi
                    JOIN MyParameterTable mpt
                      ON bi.orgid = mpt.OrgID
                    JOIN all_POHead bh
                      ON bi.documentnumber = bh.documentnumber    
                    WHERE bi.documenttype = 'PurchaseOrder'       
                      AND (
							  (NULLIF(mpt.fromdate, '') IS NULL 
							   OR bh.documentdate >= TO_DATE(mpt.fromdate, 'DD-MM-YYYY'))
							  AND
							  (NULLIF(mpt.todate, '') IS NULL 
							   OR bh.documentdate <= TO_DATE(mpt.todate, 'DD-MM-YYYY'))
							)
                ),

                -- Goods Receipt (orgid filtered here)
                all_GSE AS (
                    SELECT
                        bh.documentnumber AS number_GSEITEM,      
                        bh.documentrefdate AS date_GSEITEM,       
                        bh.senderaccount AS vendorid_GSEITEM,     
                        bh.sendername AS vendorname_GSEITEM,      
                        bi.itemid AS itemid_GSEITEM,
                        bi.itemname AS itemname_GSEITEM,
                        bi.itemdescription AS itemdescription_GSEITEM,
                        bi.unit AS unit_GSEITEM,
                        bi.acceptedqty AS qty_GSEITEM,
                        bi.rate AS rate_GSEITEM,
                        bi.basevalue AS amount_GSEITEM,
                        bi.documentref AS invnumber_GSEITEM,      
                        bh.documentrefdate AS inv_date_GSEITEM,   
                        bh.linkref AS linkref_GSEITEM,
                        po.linkref AS pe_GSEITEM
                    FROM active_bt3i bi
                    JOIN MyParameterTable mpt
                      ON bi.orgid = mpt.OrgID
                    JOIN active_bt3h bh
                      ON bh.documentnumber = bi.documentnumber    
                    LEFT JOIN all_POHead po
                      ON po.documentnumber = bh.linkref
                    WHERE bh.documenttype = 'GoodsReceipt'        
                      AND (
                          (NULLIF(mpt.fromdate, '') IS NULL OR bh.documentrefdate >= TO_DATE(mpt.fromdate, 'DD-MM-YYYY'))
                          AND
                          (NULLIF(mpt.todate, '') IS NULL OR bh.documentrefdate <= TO_DATE(mpt.todate, 'DD-MM-YYYY'))
                      )
                ),

                -- PO Totals
                totals_po AS (
                    SELECT
                        pe.subplanningelementid_PEITEM,
                        SUM(pi.basevalue_POITEM) AS TotalPOValue  
                    FROM all_PE pe
                    LEFT JOIN all_POItems pi
                      ON pe.subplanningelementid_PEITEM = pi.linkref1_POITEM
                    GROUP BY pe.subplanningelementid_PEITEM       
                ),

                -- GSE Totals
                totals_gse AS (
                    SELECT
                        pe.subplanningelementid_PEITEM,
                        SUM(gse.amount_GSEITEM) AS TotalGseValue  
                    FROM all_PE pe
                    LEFT JOIN all_POItems pi
                      ON pe.subplanningelementid_PEITEM = pi.linkref1_POITEM
                    LEFT JOIN all_GSE gse
                      ON pi.documentnumber_POITEM = gse.linkref_GSEITEM
                    AND pi.itemid_POITEM = gse.itemid_GSEITEM     
                    GROUP BY pe.subplanningelementid_PEITEM       
                ),

                -- Final Summary
                GrandSummaryReport AS (
              SELECT
                  pe.planningelementid_PEITEM AS planningelementid,
                  pe.planningelementname_PEITEM AS planningelementname,

                  TO_CHAR(
                      COALESCE(SUM(pe.basevalue_PEITEM), 0)::numeric,
                      'FM999999999.00'
                  ) AS basevalue,

                  TO_CHAR(
                      COALESCE(SUM(po.TotalPOValue), 0)::numeric,
                      'FM999999999.00'
                  ) AS totalpovalue,

                  TO_CHAR(
                      COALESCE(SUM(gse.TotalGseValue), 0)::numeric,
                      'FM999999999.00'
                  ) AS totalgsevalue

                  FROM all_PE pe
                  LEFT JOIN totals_po po
                      ON pe.subplanningelementid_PEITEM = po.subplanningelementid_PEITEM
                  LEFT JOIN totals_gse gse
                      ON pe.subplanningelementid_PEITEM = gse.subplanningelementid_PEITEM
                  GROUP BY
                      pe.planningelementid_PEITEM,
                      pe.planningelementname_PEITEM
              )
                SELECT *
                FROM GrandSummaryReport
                ORDER BY planningelementid DESC;`;

        let result = await pgConfig.query(QUERY);
        return res.sendSuccess(result.rows);
    } catch (error: any) {
        console.error("Error in getBudgetVsActuals:", error);
        return res.sendError(error.message || "Internal Server Error");
    }
}

export async function getGseData(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const orgid = searchParams.get("orgid");
        const peid = searchParams.get("peid");

        // Equivalent of req.session parsing securely
        const session = await auth.api.getSession({
            headers: req.headers,
        });

        if (!session) {
            return res.sendWarning("Unauthorized access!", "Unauthorized", 401);
        }

        let QUERY = `WITH MyParameterTable AS (
                    SELECT
                          '${orgid || ''}' AS OrgID,
                          '${peid || ''}' AS MyPEID
                ),
                All_VM AS (
                    SELECT
                    vendorid, vendorname FROM Active_vp vp       
                    left JOIN MyParameterTable mpt ON vp.organizationid = mpt.OrgID
                    where vp.organizationid = mpt.OrgID
                ),
                -- PE Details (Report 1)
                all_PE AS (
                    SELECT
                    pe.sno AS sno_PEITEM,
                    pe.planningelementid AS planningelementid_PEITEM,
                    pe.planningelementname AS planningelementname_PEITEM,
                    pe.subplanningelementid AS subplanningelementid_PEITEM,
                    pe.subplanningelementname AS subplanningelementname_PEITEM,
                    pe.level1 AS level1_PEITEM,
                    pe.unit AS unit_PEITEM,
                    pe.qty AS qty_PEITEM,
                    pe.rate AS rate_PEITEM,
                    pe.amountinlocalcurrency AS amountinlocalcurrency_PEITEM,
                    pe.itemid AS itemid_PEITEM,
                    pe.itemdescription AS itemdescription_PEITEM,
                    pe.costcentre AS costcentre_PEITEM,       
                    pe.basevalue AS basevalue_PEITEM
                    FROM active_pe pe
                    JOIN MyParameterTable mpt ON pe.organizationid = mpt.OrgID
                    AND pe.planningelementid = mpt.MyPEID      
                    AND pe.transactiontype = 'PlanningElement' 
                ),
                -- PO Header
                all_POHead AS (
                    SELECT DISTINCT
                        bh.linkref1,
                        bh.linkref,
                        bh.documentnumber,
                        bh.documentdate,
                        bh.documenttype,
                        bh.localcurrency,
                        bh.receiveraccount,
                        bh.receivername,
                        vm.vendorname
                    FROM active_bt3h bh
                    JOIN MyParameterTable mpt ON bh.orgid = mpt.OrgID
                    LEFT JOIN All_VM vm ON bh.receiveraccount = vm.vendorid
                    WHERE bh.linkref = mpt.MyPEID
                    AND bh.documenttype = 'PurchaseOrder'    
                ),
                -- PO Items (Report 2)
                all_POItems AS (
                    SELECT
                        bh.linkref1 AS pedesc_POITEM,
                        bh.linkref AS peid_POITEM,
                        bi.documentnumber AS documentnumber_POITEM,
                        bh.documentdate AS documentdate_POITEM,   
                        bh.receiveraccount AS receiveraccount_POITEM,
                        bh.vendorname AS vendorname_POITEM,       
                        bi.itemid AS itemid_POITEM,
                        bi.itemname AS itemname_POITEM,
                        bi.itemdescription AS itemdescription_POITEM,
                        bi.unit AS unit_POITEM,
                        bi.qty AS qty_POITEM,
                        bi.rate AS rate_POITEM,
                        bi.basevalue AS basevalue_POITEM,
                        bi.taxvalue AS taxvalue_POITEM,
                        bi.amountinlocalcurrency AS amountinlocalcurrency_POITEM,
                        bi.documentvalue AS documentvalue_POITEM, 
                        bh.localcurrency AS localcurrency_POITEM, 
                        bi.linkref AS linkref_POITEM,
                        bi.linkref1 AS linkref1_POITEM,
                        bh.documenttype AS documenttype_POITEM,   
                        bi.costallocationmethod AS costallocationmethod_POITEM
                    FROM active_bt3i bi
                    JOIN MyParameterTable mpt ON bi.orgid = mpt.OrgID
                    JOIN all_POHead bh ON bi.documentnumber = bh.documentnumber
                    WHERE bi.documenttype = 'PurchaseOrder'    
                ),
                -- GSE Items (Report 3)
                all_GSE AS (
                    SELECT
                        bh.documentnumber AS number_GSEITEM,     
                        bh.documentrefdate AS date_GSEITEM,       
                        bh.senderaccount AS vendorid_GSEITEM,     
                        bh.sendername AS vendorname_GSEITEM,      
                        bi.itemid AS itemid_GSEITEM,
                        bi.itemname AS itemname_GSEITEM,
                        bi.itemdescription AS itemdescription_GSEITEM,
                        bi.unit AS unit_GSEITEM,
                        bi.acceptedqty AS qty_GSEITEM,
                        bi.rate AS rate_GSEITEM,
                        bi.basevalue AS amount_GSEITEM,
                        bi.documentref AS invnumber_GSEITEM,      
                        bh.documentrefdate AS inv_date_GSEITEM,   
                        bh.linkref AS linkref_GSEITEM,
                        po.linkref AS pe_GSEITEM
                    FROM active_bt3h bh
                    JOIN active_bt3i bi ON bh.documentnumber = bi.documentnumber
                    JOIN MyParameterTable mpt ON bh.orgid = mpt.OrgID
                    left JOIN All_POhead po ON po.documentnumber = bh.linkref
                    WHERE bh.documenttype = 'GoodsReceipt'     
                    and po.linkref = mpt.MyPEID
                ),
                -- Aggregated totals by subplanningelementid   
                totals_po AS (
                    SELECT
                        pe.subplanningelementid_PEITEM,        
                        SUM(pi.basevalue_POITEM) AS TotalPOValue
                    FROM all_PE pe
                    LEFT JOIN all_POItems pi ON pe.subplanningelementid_PEITEM = pi.linkref1_POITEM
                    GROUP BY pe.subplanningelementid_PEITEM    
                ),
                totals_gse AS (
                    SELECT
                        pe.subplanningelementid_PEITEM,        
                        SUM(gse.amount_GSEITEM) AS TotalGseValue
                    FROM all_PE pe
                    LEFT JOIN all_POItems pi ON pe.subplanningelementid_PEITEM = pi.linkref1_POITEM
                    LEFT JOIN all_GSE gse ON pi.documentnumber_POITEM = gse.linkref_GSEITEM and pi.itemid_POITEM = gse.itemid_GSEITEM
                    GROUP BY pe.subplanningelementid_PEITEM    
                ),
                SummaryReport AS (
                    SELECT
                        pe.sno_PEITEM,
                        pe.planningelementid_PEITEM,
                        pe.planningelementname_PEITEM,
                        pe.subplanningelementid_PEITEM,
                        pe.subplanningelementname_PEITEM,        
                        pe.level1_PEITEM,
                        pe.unit_PEITEM,
                        pe.qty_PEITEM,
                        TO_CHAR(ROUND(pe.basevalue_PEITEM::numeric, 2), 'FM999999999.00') AS basevalue_PEITEM,
                        TO_CHAR(ROUND(po.TotalPOValue::numeric, 2), 'FM999999999.00') AS TotalPOValue,
                        TO_CHAR(ROUND(gse.TotalGseValue::numeric, 2), 'FM999999999.00') AS TotalGseValue,
                        TO_CHAR(ROUND((COALESCE(pe.basevalue_PEITEM, 0) - COALESCE(gse.TotalGseValue, 0))::numeric, 2), 'FM999999999.00') AS difference,
                        TO_CHAR(ROUND(CASE
                            WHEN pe.basevalue_PEITEM IS NULL OR pe.basevalue_PEITEM = 0 THEN NULL
                            ELSE (COALESCE(gse.TotalGseValue, 0)::numeric / pe.basevalue_PEITEM::numeric) * 100
                        END, 2), 'FM999999990.00"%"') AS utilization,
                        CASE
                            WHEN gse.TotalGseValue > pe.basevalue_PEITEM THEN 'Exceeded'
                            WHEN gse.TotalGseValue = pe.basevalue_PEITEM THEN 'FullyUtilized'
                            WHEN gse.TotalGseValue < pe.basevalue_PEITEM THEN 'WithinBudget'
                            ELSE 'Within Budget'
                        END AS status
                    from all_PE pe
                    LEFT JOIN totals_po po ON pe.subplanningelementid_PEITEM = po.subplanningelementid_PEITEM
                    LEFT JOIN totals_gse gse ON pe.subplanningelementid_PEITEM = gse.subplanningelementid_PEITEM
                ),
                --Final Query (Report 4)
                final_result AS (
                    SELECT
                        COALESCE(pe.sno_PEITEM, '') AS sno,        
                        COALESCE(pe.planningelementid_PEITEM, '') AS pe_planningelementid,
                        COALESCE(pe.planningelementname_PEITEM, '') AS pe_planningelementname,
                        COALESCE(pe.subplanningelementid_PEITEM, '') AS pe_subplanningelementid,
                        COALESCE(pe.subplanningelementname_PEITEM, '') AS pe_subplanningelementname,
                        COALESCE(pe.level1_PEITEM, '') AS pe_level1,
                        COALESCE(pe.unit_PEITEM, '') AS pe_unit,   
                        COALESCE(CAST(CASE WHEN ROW_NUMBER() OVER (PARTITION BY pe.subplanningelementid_PEITEM ORDER BY pi.documentnumber_POITEM) = 1 THEN pe.qty_PEITEM END AS TEXT), '') AS pe_qty,
                        COALESCE(CASE WHEN ROW_NUMBER() OVER (PARTITION BY pe.subplanningelementid_PEITEM ORDER BY pi.documentnumber_POITEM) = 1 THEN TO_CHAR(pe.rate_PEITEM, 'FM999999999.00') END, '') AS pe_rate,
                        COALESCE(CASE WHEN ROW_NUMBER() OVER (PARTITION BY pe.subplanningelementid_PEITEM ORDER BY pi.documentnumber_POITEM) = 1 THEN TO_CHAR(pe.amountinlocalcurrency_PEITEM, 'FM999999999.00') END, '') AS pe_amount,
                        COALESCE(CASE WHEN ROW_NUMBER() OVER (PARTITION BY pe.subplanningelementid_PEITEM ORDER BY pi.documentnumber_POITEM) = 1 THEN TO_CHAR(pe.basevalue_PEITEM, 'FM999999999.00') END, '') AS pe_basevalue,
                        COALESCE(pe.costcentre_PEITEM, '') AS costcentre,
                        COALESCE(pi.documentnumber_POITEM, '') AS po_number,
                        COALESCE(TO_CHAR(pi.documentdate_POITEM, 'YYYY-MM-DD'), '') AS po_date,
                        COALESCE(pi.itemid_POITEM, '') AS po_itemid, 
                        COALESCE(pi.itemname_POITEM, '') AS po_itemname_IM,
                        COALESCE(pi.unit_POITEM, '') AS po_unit,     
                        COALESCE(CASE WHEN ROW_NUMBER() OVER (PARTITION BY pi.documentnumber_POITEM, pi.itemid_POITEM ORDER BY pi.itemid_POITEM ASC, gse.number_GSEITEM, gse.itemid_GSEITEM) = 1 THEN CAST(pi.qty_POITEM AS TEXT) END, '') AS po_qty,
                        COALESCE(CASE WHEN ROW_NUMBER() OVER (PARTITION BY pi.documentnumber_POITEM, pi.itemid_POITEM ORDER BY pi.itemid_POITEM ASC, gse.number_GSEITEM, gse.itemid_GSEITEM) = 1 THEN TO_CHAR(pi.rate_POITEM, 'FM999999999.00') END, '') AS po_rate,
                        COALESCE(CASE WHEN ROW_NUMBER() OVER (PARTITION BY pi.documentnumber_POITEM, pi.itemid_POITEM ORDER BY pi.itemid_POITEM ASC, gse.number_GSEITEM, gse.itemid_GSEITEM) = 1 THEN TO_CHAR(pi.basevalue_POITEM, 'FM999999999.00') END, '') AS po_basevalue,
                        COALESCE(CASE WHEN ROW_NUMBER() OVER (PARTITION BY pi.documentnumber_POITEM, pi.itemid_POITEM ORDER BY pi.itemid_POITEM ASC, gse.number_GSEITEM, gse.itemid_GSEITEM) = 1 THEN TO_CHAR(pi.taxvalue_POITEM, 'FM999999999.00') END, '') AS po_taxvalue,
                        COALESCE(CASE WHEN ROW_NUMBER() OVER (PARTITION BY pi.documentnumber_POITEM, pi.itemid_POITEM ORDER BY pi.itemid_POITEM ASC, gse.number_GSEITEM, gse.itemid_GSEITEM) = 1 THEN TO_CHAR(pi.amountinlocalcurrency_POITEM, 'FM999999999.00') END, '') AS po_amount,
                        COALESCE(pi.receiveraccount_POITEM, '') AS po_receiveraccount,
                        COALESCE(pi.vendorname_POITEM, '') AS po_receivername,
                        COALESCE(gse.number_GSEITEM, '') AS number,
                        COALESCE(TO_CHAR(gse.date_GSEITEM, 'YYYY-MM-DD'), '') AS date,
                        COALESCE(gse.itemid_GSEITEM, '') AS itemid,
                        COALESCE(gse.itemdescription_GSEITEM, '') AS itemdescription,
                        COALESCE(gse.unit_GSEITEM, '') AS unit,      
                        COALESCE(CAST(gse.qty_GSEITEM AS TEXT), '') AS qty,
                        COALESCE(TO_CHAR(gse.rate_GSEITEM, 'FM999999999.00'), '') AS rate,
                        COALESCE(TO_CHAR(gse.amount_GSEITEM, 'FM999999999.00'), '') AS amount,
                        COALESCE(CASE WHEN ROW_NUMBER() OVER (PARTITION BY pe.subplanningelementid_PEITEM ORDER BY pi.documentnumber_POITEM, pi.itemid_POITEM,gse.number_GSEITEM,gse.itemid_GSEITEM) = 1 THEN TO_CHAR(pe.amountinlocalcurrency_PEITEM, 'FM999999999.00') END, '') AS pe_amount,
                        COALESCE(CASE WHEN ROW_NUMBER() OVER (PARTITION BY pe.subplanningelementid_PEITEM ORDER BY pi.documentnumber_POITEM) = 1 THEN TO_CHAR(pe.basevalue_PEITEM, 'FM999999999.00') END, '') AS total_pe_value,
                        COALESCE(CASE WHEN ROW_NUMBER() OVER (PARTITION BY pe.subplanningelementid_PEITEM ORDER BY pi.documentnumber_POITEM, pi.itemid_POITEM) = 1 THEN TO_CHAR(pot.TotalPOValue, 'FM999999999.00') END, '') AS TotalPOValue,
                        COALESCE(CASE WHEN ROW_NUMBER() OVER (PARTITION BY pe.subplanningelementid_PEITEM ORDER BY pi.documentnumber_POITEM, pi.itemid_POITEM,gse.number_GSEITEM, gse.itemid_GSEITEM) = 1 THEN TO_CHAR(pog.TotalGseValue, 'FM999999999.00') END, '') AS TotalGseValue,
                        COALESCE(CASE WHEN ROW_NUMBER() OVER (PARTITION BY pe.subplanningelementid_PEITEM ORDER BY pi.documentnumber_POITEM, pi.itemid_POITEM) = 1 THEN TO_CHAR(pe.amountinlocalcurrency_PEITEM - COALESCE(pog.TotalGseValue,0), 'FM999999999.00') END, '') AS remaining_budget,
                        COALESCE(CASE WHEN ROW_NUMBER() OVER (PARTITION BY pe.subplanningelementid_PEITEM ORDER BY pi.documentnumber_POITEM, pi.itemid_POITEM) = 1 THEN TO_CHAR(((COALESCE(pog.TotalGseValue,0)) / NULLIF(pe.amountinlocalcurrency_PEITEM,0)) * 100, 'FM999999999.00') || '%' END, '') AS utilization,
                        COALESCE(CASE WHEN ROW_NUMBER() OVER (PARTITION BY pe.subplanningelementid_PEITEM ORDER BY pi.documentnumber_POITEM, pi.itemid_POITEM) = 1 THEN CASE WHEN COALESCE(pog.TotalGseValue,0) > pe.amountinlocalcurrency_PEITEM THEN 'Exceeded' ELSE 'WithinBudget' END END, '') AS remark
                    FROM all_PE pe
                    LEFT JOIN all_POItems pi ON pe.subplanningelementid_PEITEM = pi.linkref1_POITEM
                    LEFT JOIN all_GSE gse ON pi.documentnumber_POITEM = gse.linkref_GSEITEM and pi.itemid_POITEM = gse.itemid_GSEITEM
                    LEFT JOIN totals_po pot ON pe.subplanningelementid_PEITEM = pot.subplanningelementid_PEITEM
                    LEFT JOIN totals_gse pog ON pe.subplanningelementid_PEITEM = pog.subplanningelementid_PEITEM
                )
                SELECT * FROM all_GSE order by number_GSEITEM, date_GSEITEM;`;

        let result = await pgConfig.query(QUERY);
        return res.sendSuccess(result.rows);
    } catch (error: any) {
        console.error("Error in getGseData:", error);
        return res.sendError(error.message || "Internal Server Error");
    }
}

export async function getContractHierarchy(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const orgid = searchParams.get("orgid") || 'OM0000000001';
        const peid = searchParams.get("peid") || '';

        // Equivalent of req.session parsing securely
        const session = await auth.api.getSession({
            headers: req.headers,
        });

        if (!session) {
            return res.sendWarning("Unauthorized access!", "Unauthorized", 401);
        }

        let QUERY = `WITH MyParameterTable AS (
                    SELECT
                          '${orgid}' AS OrgID,
                          '${peid}' AS MyPEID
                ),
                all_PE AS (
                    SELECT DISTINCT
                        pe.planningelementid AS pe_planningelementid,
                        pe.planningelementname AS pe_planningelementname,
                        pe.subplanningelementid AS subplanningelementid_PEITEM
                    FROM active_pe pe
                    JOIN MyParameterTable mpt ON pe.organizationid = mpt.OrgID
                    WHERE pe.transactiontype = 'PlanningElement' 
                      AND (NULLIF(mpt.MyPEID, '') IS NULL OR pe.planningelementid = mpt.MyPEID)
                ),
                all_POItems AS (
                    SELECT DISTINCT
                        bi.documentnumber AS po_number,
                        bh.documentdate AS po_date,
                        bi.linkref1 AS linkref1_POITEM
                    FROM active_bt3i bi
                    JOIN MyParameterTable mpt ON bi.orgid = mpt.OrgID
                    JOIN active_bt3h bh ON bi.documentnumber = bh.documentnumber
                    WHERE bi.documenttype = 'PurchaseOrder'    
                ),
                all_GSE AS (
                    SELECT DISTINCT
                        bh.documentnumber AS number,     
                        bh.documentrefdate AS date,       
                        bh.linkref AS linkref_GSEITEM
                    FROM active_bt3h bh
                    JOIN MyParameterTable mpt ON bh.orgid = mpt.OrgID
                    WHERE bh.documenttype = 'GoodsReceipt'     
                )
                SELECT DISTINCT
                    pe.pe_planningelementid,
                    pe.pe_planningelementname,
                    pi.po_number,
                    pi.po_date,
                    gse.number AS gse_number,
                    gse.date AS gse_date
                FROM all_PE pe
                LEFT JOIN all_POItems pi ON pe.subplanningelementid_PEITEM = pi.linkref1_POITEM
                LEFT JOIN all_GSE gse ON pi.po_number = gse.linkref_GSEITEM
                ORDER BY pe.pe_planningelementid, pi.po_number, gse.number;`;

        let result = await pgConfig.query(QUERY);
        
        const contractsMap = new Map();

        result.rows.forEach(row => {
            if (!row.pe_planningelementid) return;

            if (!contractsMap.has(row.pe_planningelementid)) {
                contractsMap.set(row.pe_planningelementid, {
                    planningelementid: row.pe_planningelementid,
                    planningelementname: row.pe_planningelementname,
                    pos: new Map()
                });
            }

            const contract = contractsMap.get(row.pe_planningelementid);

            if (row.po_number && row.po_number.trim() !== '') {
                if (!contract.pos.has(row.po_number)) {
                    contract.pos.set(row.po_number, {
                        number: row.po_number,
                        date: row.po_date,
                        gses: new Map()
                    });
                }

                const po = contract.pos.get(row.po_number);

                if (row.gse_number && row.gse_number.trim() !== '') {
                    if (!po.gses.has(row.gse_number)) {
                        po.gses.set(row.gse_number, {
                            number: row.gse_number,
                            date: row.gse_date
                        });
                    }
                }
            }
        });

        const hierarchicalData = Array.from(contractsMap.values()).map((contract: any) => ({
            ...contract,
            pos: Array.from(contract.pos.values()).map((po: any) => ({
                ...po,
                gses: Array.from(po.gses.values())
            }))
        }));

        return res.sendSuccess(hierarchicalData);
    } catch (error: any) {
        console.error("Error in getContractHierarchy:", error);
        return res.sendError(error.message || "Internal Server Error");
    }
}

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const action = searchParams.get("action");

    if (action === "getBudgetVsActuals") {
        return getBudgetVsActuals(req);
    }

    if (action === "getGseData") {
        return getGseData(req);
    }

    if (action === "getContractHierarchy") {
        return getContractHierarchy(req);
    }

    return res.sendError("Invalid action", [], 400);
}
